import {
  routeAppKitConnectorImages,
  routeAppKitHostedReads,
} from "../support/appKitHostedReads";
import type { Page } from "@playwright/test";
import type { ApiSubscriptionCoverage } from "../../generated/models/ApiSubscriptionCoverage";
import { ApiSubscriptionCoverageMode as Mode } from "../../generated/models/ApiSubscriptionCoverageMode";
import { ApiSubscriptionCoverageSource as Source } from "../../generated/models/ApiSubscriptionCoverageSource";
import { ApiSubscriptionCoverageStatus as Status } from "../../generated/models/ApiSubscriptionCoverageStatus";
import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
} from "../testHelpers";
import {
  hideNextDevOverlay,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import { RESPONSE_TIMEOUT_MS } from "../support/routeReadiness";
import { routeIdentityPageGateway } from "../support/identityPageGateway";
import {
  installSubscriptionFixtures,
  subscriptionCoverageFixture,
} from "../support/subscriptionFixtures";

const phase = process.env["SUBSCRIPTION_AUDIT_PHASE"] ?? "after";
const fullAudit = Boolean(process.env["SUBSCRIPTION_AUDIT_PHASE"]);
const SUBSCRIPTION_PROFILE_KEY = "0x0000000000000000000000000000000000000529";
const SUBSCRIPTION_CONTRACT = "0x33fd426905f149f8376e227d0c9d3340aad17af1";

async function setSubscriptionViewer(page: Page, owner: boolean) {
  await page.addInitScript(
    ({ owner, address }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      if (!owner) return;
      const token = [
        btoa(JSON.stringify({ alg: "none", typ: "JWT" })),
        btoa(JSON.stringify({ sub: address, exp: 2000000000 })),
        "",
      ].join(".");
      localStorage.setItem("6529-wallet-active-address", address);
      localStorage.setItem(
        "6529-wallet-accounts",
        JSON.stringify([
          {
            address,
            jwt: token,
            role: null,
            refreshToken: null,
            authSessionVersion: "v2",
            profileId: "00000000-0000-4000-8000-000000000531",
            profileHandle: "playwright",
          },
        ])
      );
    },
    { owner, address: SUBSCRIPTION_PROFILE_KEY }
  );
}

const point = (token_id: number) => ({
  token_id,
  mint_at: new Date(Date.UTC(2026, 10, 16 + (token_id - 575) * 2, 15, 40)),
});
const unfunded = (
  token_id: number,
  deadline: string | null = "2026-11-17T14:30:00Z"
) => ({
  ...subscriptionCoverageFixture().next_unfunded!,
  ...point(token_id),
  requested_mints: 1,
  funded_mints: 0,
  missing_mints: 1,
  top_up_deadline: deadline ? new Date(deadline) : null,
});
const states: ReadonlyArray<
  readonly [string, Partial<ApiSubscriptionCoverage> | "loading" | "error"]
> = [
  [
    "not-set-up",
    {
      status: Status.NotSetUp,
      mode: null,
      balance_eth: "0",
      mint_capacity: 0,
      allocated_mints: 0,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: null,
    },
  ],
  [
    "no-eligibility",
    {
      status: Status.NoCurrentEligibility,
      eligibility_count: 0,
      allocated_mints: 0,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: null,
    },
  ],
  [
    "no-selections",
    {
      status: Status.NoUpcomingSelections,
      mode: Mode.Manual,
      allocated_mints: 0,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: null,
    },
  ],
  [
    "covered",
    {
      subscribe_all_editions: true,
      eligibility_count: 3,
      status: Status.Covered,
      fully_funded_drops: 8,
      funded_through: point(582),
      next_unfunded: null,
    },
  ],
  [
    "plan-top-up",
    {
      status: Status.EarlyWarning,
      fully_funded_drops: 5,
      funded_through: point(579),
      next_unfunded: unfunded(580, "2026-11-27T14:30:00Z"),
    },
  ],
  [
    "running-low",
    {
      status: Status.RunningLow,
      fully_funded_drops: 2,
      funded_through: point(576),
      next_unfunded: unfunded(577, "2026-11-20T14:30:00Z"),
    },
  ],
  [
    "zero-funded",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, "2026-11-16T14:30:00Z"),
    },
  ],
  [
    "one-funded",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 1,
      funded_through: point(575),
      next_unfunded: unfunded(576),
    },
  ],
  [
    "zoku-manual",
    {
      status: Status.ActionRequired,
      mode: Mode.Manual,
      subscribe_all_editions: false,
      eligibility_count: 1,
      fully_funded_drops: 1,
      mint_capacity: 1,
      allocated_mints: 1,
      balance_eth: "0.06529",
      funded_through: point(575),
      next_unfunded: null,
      minimum_top_up: null,
      recommended_top_up: null,
    },
  ],
  [
    "no-deadline",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, null),
    },
  ],
  [
    "unknown",
    {
      status: Status.Unknown,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: null,
    },
  ],
  [
    "partial-editions",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      eligibility_count: 3,
      subscribe_all_editions: true,
      balance_eth: "0.06529",
      mint_capacity: 1,
      allocated_mints: 1,
      next_unfunded: {
        ...unfunded(575, "2026-11-16T14:30:00Z"),
        requested_mints: 3,
        funded_mints: 1,
        missing_mints: 2,
      },
    },
  ],
  [
    "deadline-passed",
    {
      calculated_at: new Date("2026-11-16T14:31:00Z"),
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, "2026-11-16T14:30:00Z"),
    },
  ],
  [
    "mint-paid",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, null),
    },
  ],
  [
    "mint-payment-error",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, null),
    },
  ],
  [
    "mint-payment-loading",
    {
      status: Status.ActionRequired,
      fully_funded_drops: 0,
      funded_through: null,
      next_unfunded: unfunded(575, null),
    },
  ],
  [
    "forecast-cap",
    {
      status: Status.Covered,
      fully_funded_drops: 24,
      funded_through: point(598),
      next_unfunded: null,
    },
  ],
  ["loading", "loading"],
  ["api-error", "error"],
];

function coverageFor(overrides: Partial<ApiSubscriptionCoverage>) {
  const funded = overrides.fully_funded_drops ?? 0;
  const eligibility = overrides.eligibility_count ?? 1;
  const next = overrides.next_unfunded ?? null;
  const perDrop = overrides.subscribe_all_editions
    ? eligibility
    : (next?.requested_mints ?? 1);
  return subscriptionCoverageFixture({
    calculated_at: new Date("2026-11-16T10:00:00Z"),
    eligibility_count: eligibility,
    subscribe_all_editions: false,
    balance_eth: (funded * perDrop * 0.06529).toFixed(5),
    mint_capacity: funded * perDrop,
    allocated_mints: funded * perDrop,
    minimum_top_up: null,
    recommended_top_up: null,
    forecast: {
      ...subscriptionCoverageFixture().forecast,
      horizon_start_token_id: 575,
      horizon_end_token_id: 598,
      horizon_drop_count: 24,
      forecast_truncated: true,
    },
    ...overrides,
    consolidation_key: SUBSCRIPTION_PROFILE_KEY,
    next_unfunded: next
      ? {
          ...next,
          requested_mints: perDrop,
          funded_mints: next.funded_mints,
          missing_mints: perDrop - next.funded_mints,
          required_eth: (perDrop * 0.06529).toFixed(5),
          shortfall_eth: ((perDrop - next.funded_mints) * 0.06529).toFixed(5),
        }
      : null,
  });
}

test.describe("Subscription status sandbox @auth @medium @local-only", () => {
  // Compile the first local route before timing navigation and the French reload.
  test.use({ devRoutes: ["/playwright/subscriptions"] });

  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Requires the local subscription sandbox."
  );
  test.beforeEach(async ({ page }) => {
    await routeIdentityPageGateway(page, []);
  });

  test("keeps the owner subscription shortcut clear of the picture and opens Top up", async ({
    page,
    context,
  }, testInfo) => {
    await hideNextDevOverlay(context);
    await setSubscriptionViewer(page, true);
    await installSubscriptionFixtures(page);
    await routeAppKitHostedReads(page);
    await routeAppKitConnectorImages(page);
    let coverageRequested = false;
    page.on("request", (request) => {
      if (request.url().includes("/subscriptions/consolidation/coverage/")) {
        coverageRequested = true;
      }
    });
    await page.setViewportSize({ width: 320, height: 850 });
    await page.goto("/playwright/subscriptions", {
      waitUntil: "domcontentloaded",
    });
    const header = page
      .getByRole("main")
      .locator('section[aria-labelledby="profile-heading"]');
    const shortcut = header.getByRole("link", { name: /^Subscriptions/ });
    if (testInfo.project.name === "capacitor-ios-sim") {
      await expect(page).toHaveURL(/\/playwright$/, {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expect(header).toBeVisible();
      await expect(shortcut).toHaveCount(0);
      expect(coverageRequested).toBe(false);
      await expect(
        page
          .getByRole("navigation", { name: "Identity sections" })
          .getByRole("link", { name: "Subscriptions" })
      ).toHaveCount(0);
      return;
    }
    await expect(shortcut).toHaveAccessibleName(
      "Subscriptions Running low · Top up",
      { timeout: RESPONSE_TIMEOUT_MS }
    );
    expect(coverageRequested).toBe(true);
    await expect(shortcut).toHaveAttribute(
      "href",
      "/playwright/subscriptions#profile-subscriptions-top-up"
    );
    const avatar = page.getByRole("main").locator("[data-profile-avatar]");
    const statusIcon = header
      .getByRole("link", { name: /^Subscriptions/ })
      .locator("svg");
    const preferences = header.getByRole("link", {
      name: "Preferences",
      exact: true,
    });
    for (const width of [320, 390, 639, 640, 768]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(preferences).toBeVisible();
      await expect(
        page.getByRole("main").locator("[data-profile-edit-trigger]")
      ).toHaveCount(0);
      await expect(async () => {
        const [picture, button, settings, icon, title, action] =
          await Promise.all([
            avatar.boundingBox(),
            shortcut.boundingBox(),
            preferences.boundingBox(),
            statusIcon.boundingBox(),
            shortcut.getByText("Subscriptions", { exact: true }).boundingBox(),
            shortcut
              .getByText("Running low · Top up", { exact: true })
              .boundingBox(),
          ]);
        if (!picture || !button || !settings || !icon || !title || !action) {
          throw new Error("Missing owner header controls");
        }
        const textEnd = Math.max(
          title.x + title.width,
          action.x + action.width
        );
        expect(button.x + button.width - textEnd).toBeCloseTo(
          icon.x - button.x,
          1
        );
        expect(action.height).toBeCloseTo(title.height, 1);
        if (width >= 639) {
          expect(action.y).toBeCloseTo(title.y, 1);
          expect(action.x).toBeGreaterThan(title.x + title.width);
        } else {
          expect(action.y).toBeGreaterThanOrEqual(title.y + title.height - 2);
          expect(action.x).toBeCloseTo(title.x, 0);
        }
        expect(button.height).toBeCloseTo(36, 0);
        expect(settings.height).toBeCloseTo(36, 0);
        expect(button.x + button.width).toBeLessThanOrEqual(width - 3);
        const besidePhoto = button.y < picture.y + picture.height;
        if (width >= 639) expect(besidePhoto).toBe(true);
        if (besidePhoto)
          expect(button.x - picture.x - picture.width).toBeGreaterThanOrEqual(
            12
          );
        else
          expect(button.y).toBeGreaterThanOrEqual(picture.y + picture.height);
        const available = await preferences.evaluate(
          (node) => node.parentElement!.clientWidth
        );
        if (button.width + 8 + settings.width > available + 1) {
          expect(settings.y).toBeGreaterThanOrEqual(button.y + button.height);
          expect(settings.x + settings.width).toBeCloseTo(
            button.x + button.width,
            0
          );
        } else {
          expect(settings.x - button.x - button.width).toBeCloseTo(8, 1);
          expect(settings.y + settings.height / 2).toBeCloseTo(
            button.y + button.height / 2,
            1
          );
        }
      }).toPass({ timeout: 5000 });
    }
    if (testInfo.project.use.hasTouch) {
      await statusIcon.tap();
    } else {
      await shortcut.press("Enter");
    }
    const dialog = page.getByRole("dialog", { name: "Top up", exact: true });
    const heading = dialog.getByRole("heading", {
      name: "Top up",
      exact: true,
    });
    await expect(heading).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(heading).toBeFocused();

    const count = dialog.getByRole("spinbutton");
    await count.fill("2");
    const connect = dialog.getByRole("button", {
      name: "Connect Wallet",
      exact: true,
    });
    if (testInfo.project.use.hasTouch) {
      await connect.tap();
    } else {
      await connect.press("Enter");
    }
    const picker =
      testInfo.project.name === "capacitor-android-sim"
        ? page.getByRole("dialog", { name: "Connect", exact: true })
        : page.getByTestId("w3m-modal-card");
    const close = picker.getByRole("button", { name: "Close", exact: true });
    await expect(close).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(count).toBeHidden();
    await close.click();
    await expect(count).toHaveValue("2");
    await expect(dialog.getByRole("status")).toHaveText("0.13058 ETH");
    await expect(connect).toBeEnabled();
    await expect(connect).toBeFocused();
    await expect(connect).toHaveAccessibleDescription(
      "Next Top up 0.13058 ETH"
    );
  });

  for (const width of [320, 640, 1024]) {
    test(`reserves space for the Armenian warning at ${width} px`, async ({
      page,
      context,
    }, testInfo) => {
      testInfo.skip(
        !testInfo.project.name.startsWith("web-"),
        "This checks phone and desktop web layouts with a published Website."
      );
      await hideNextDevOverlay(context);
      await setSubscriptionViewer(page, true);
      await installSubscriptionFixtures(page);
      await page.addInitScript(() => {
        localStorage.setItem("6529-language-preference", "hy-AM");
      });
      const coverage = Promise.withResolvers<void>();
      await page.route(
        "**/subscriptions/consolidation/coverage/**",
        async (route) => {
          await coverage.promise;
          await route.fulfill({ json: subscriptionCoverageFixture() });
        }
      );
      await page.setViewportSize({ width, height: 850 });
      const header = page
        .getByRole("main")
        .locator('section[aria-labelledby="profile-heading"]');
      const loading = header.getByRole("status", {
        name: "Բաժանորդագրության ծածկույթը բեռնվում է",
      });
      const website = header.getByRole("link", {
        name: "Բացել playwright կայքը",
      });
      let reservedHeight: number;
      let siteTop: number | undefined;
      try {
        await page.goto("/playwright", {
          waitUntil: "domcontentloaded",
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        });
        await expect(loading).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        reservedHeight = await loading.evaluate(
          (el) => el.getBoundingClientRect().height
        );
        if (width >= 1024) {
          await expect(website).toBeVisible();
          siteTop = await website.evaluate(
            (el) => el.getBoundingClientRect().top
          );
        }
      } finally {
        coverage.resolve();
      }
      const shortcut = header.getByRole("link", {
        name: "Բաժանորդագրություններ Պահանջվում է գործողություն · Համալրել",
      });
      await expect(shortcut).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
      const button = await shortcut.boundingBox();
      if (!button)
        throw new Error("Missing Subscriptions after coverage loaded");
      const coarsePointer = await page.evaluate(
        () => matchMedia("(any-pointer: coarse)").matches
      );
      expect(button.height).toBeGreaterThanOrEqual(
        width >= 1024 && coarsePointer ? 44 : 36
      );
      expect(button.height).toBeCloseTo(reservedHeight, 1);
      if (width >= 640) {
        const settings = await header
          .getByRole("link", { name: "Նախընտրություններ", exact: true })
          .boundingBox();
        if (!settings)
          throw new Error("Missing Preferences beside Subscriptions");
        expect(button.height).toBeCloseTo(settings.height, 1);
        expect(button.y).toBeCloseTo(settings.y, 1);
      }
      if (siteTop !== undefined) {
        const site = await website.boundingBox();
        if (!site) throw new Error("Missing Website after coverage loaded");
        expect(site.y).toBeCloseTo(siteTop, 1);
        expect(site.height).toBeCloseTo(button.height, 1);
        expect(site.y).toBeCloseTo(button.y, 1);
      }
      await expectNoHorizontalOverflow(page);
    });
  }

  test("keeps the active Subscriptions tab and top-up options in French after reloading", async ({
    page,
    context,
  }, testInfo) => {
    testInfo.skip(
      !testInfo.project.name.startsWith("web-"),
      "This checks the browser language preference on web profiles."
    );
    test.setTimeout(240000);
    await hideNextDevOverlay(context);
    await setSubscriptionViewer(page, true);
    await page.clock.setFixedTime(new Date("2026-10-06T12:00:00Z"));
    await installSubscriptionFixtures(page);
    await page.goto("/playwright/subscriptions", {
      waitUntil: "domcontentloaded",
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page
        .getByRole("navigation", { name: "Identity sections" })
        .getByRole("link", { name: "Subscriptions", exact: true })
    ).toHaveAttribute("aria-current", "page", { timeout: RESPONSE_TIMEOUT_MS });
    await page.evaluate(() => {
      localStorage.setItem("6529-language-preference", "fr-FR");
    });
    await page.reload({
      waitUntil: "domcontentloaded",
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    const tabs = page.getByRole("navigation", { name: "Sections d’identité" });
    await expect(
      tabs.getByRole("link", { name: "Abonnements", exact: true })
    ).toHaveAttribute("aria-current", "page", { timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      page.getByRole("main").locator("[data-profile-edit-trigger]")
    ).toHaveCount(0);
    for (const label of ["Identité", "Validateurs", "Historique"]) {
      await expect(
        tabs.getByRole("link", { name: label, exact: true })
      ).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);

    if (testInfo.project.use.hasTouch) {
      await page.setViewportSize({ width: 320, height: 680 });
    }
    const topUp = page
      .getByRole("region", { name: "3 Drops financés", exact: true })
      .getByRole("button", {
        name: "Ajouter des fonds",
        exact: true,
      });
    await expect(topUp).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await topUp.click();
    const dialog = page.getByRole("dialog", {
      name: "Ajouter des fonds",
      exact: true,
    });
    await dialog
      .getByRole("button", { name: "Afficher les abonnements Deep Time" })
      .click();
    const options = dialog.getByRole("radio", { name: /^Reste de / });
    await expect(options).toHaveCount(6);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const rows = await options.evaluateAll((radios) =>
      radios.map((radio) => {
        const row = radio.closest("label");
        const price = document.getElementById(`${radio.id}-amount`);
        if (!row || !price || !row.contains(price)) {
          throw new Error("Missing subscription option or amount");
        }
        const amount = price.getBoundingClientRect();
        const label = row.getBoundingClientRect();
        const beforePrice = Array.from(row.querySelectorAll("span")).filter(
          (span) => !span.childElementCount && !price.contains(span)
        );
        return {
          touchHeight: label.height,
          fits:
            beforePrice.length === 2 &&
            amount.right <= label.right &&
            beforePrice.every(
              (span) =>
                span.scrollWidth <= span.clientWidth + 1 &&
                span.getBoundingClientRect().right <= amount.left
            ),
        };
      })
    );
    for (const row of rows) {
      expect(row.touchHeight).toBeGreaterThanOrEqual(44);
      expect(row.fits).toBe(true);
    }
    await expectNoHorizontalOverflow(page);
  });

  test("shows the rollover forecast and returns to a single eligibility badge at card 4", async ({
    page,
    context,
  }, testInfo) => {
    // The native iOS project hides the profile Subscriptions tab.
    testInfo.skip(
      !testInfo.project.name.startsWith("web-"),
      "The rollover forecast exercises the desktop and mobile web layouts."
    );
    test.setTimeout(240000);
    await hideNextDevOverlay(context);
    await page.clock.setFixedTime(new Date("2027-01-02T12:00:00Z"));
    await installSubscriptionFixtures(page);

    let forecast: number | null = null;
    let cardFourNext = false;
    let cardFourRequest = 10;
    await page.route(
      (url) => url.pathname.includes("/subscriptions/consolidation/details/"),
      (route) =>
        route.fulfill({
          json: {
            balance: 0.4,
            automatic: false,
            subscribe_all_editions: false,
            subscription_eligibility_count: cardFourNext ? 5 : 10,
            ...(cardFourNext
              ? {}
              : {
                  eligibility_rollover: {
                    next_card_position: 2,
                    current_season_eligibility: forecast,
                  },
                }),
          },
        })
    );
    await page.route(
      (url) =>
        url.pathname.includes("/subscriptions/consolidation/upcoming-memes/"),
      (route) =>
        route.fulfill({
          json: [false, false, true].map((estimated, index) => ({
            token_id: (cardFourNext ? 597 : 596) + index,
            contract: SUBSCRIPTION_CONTRACT,
            subscribed: true,
            subscribed_count:
              cardFourNext && index === 1 ? cardFourRequest : 10,
            ...(cardFourNext && index !== 0
              ? {}
              : {
                  eligibility_count: estimated ? forecast : 10,
                  eligibility_is_estimate: estimated,
                }),
          })),
        })
    );

    const loadSubscriptions = () =>
      page.goto("/playwright/subscriptions", {
        waitUntil: "domcontentloaded",
        timeout: 120000,
      });
    const upcoming = page.getByRole("region", { name: "Upcoming Drops" });
    const editionPreference = page.getByRole("group", {
      name: "Edition Preference",
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSubscriptions();

    await expect(
      upcoming.getByText("Eligibility x10", { exact: true })
    ).toHaveCount(2, { timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      upcoming.getByText("Eligibility pending", { exact: true })
    ).toBeAttached();
    await expect(editionPreference).toContainText(
      "Cards 2–3 x10 · Card 4 onward —"
    );
    await expect(
      editionPreference.getByText("Eligibility pending")
    ).toBeAttached();

    forecast = 5;
    await loadSubscriptions();
    await expect(
      upcoming.getByText("Estimated airdrop ×5", { exact: true })
    ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const estimateExplanation = upcoming.getByText(
      "Based on current holdings, the estimated airdrop is 5 of the 10 requested.",
      { exact: true }
    );
    await expect(estimateExplanation).toBeVisible();
    await expect(
      upcoming.getByText("Requested", { exact: true })
    ).toBeVisible();
    await expect(editionPreference).toContainText(
      "Cards 2–3 x10 · Card 4 onward est. x5"
    );
    await expectNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 390, height: 900 });
    await expect(estimateExplanation).toBeVisible();
    const visitorControls = upcoming
      .getByRole("group", {
        name: "Subscription quantity for The Memes #598",
      })
      .locator("..");
    await expect(visitorControls).toBeVisible();
    await expect(visitorControls).toHaveCSS("flex-direction", "column-reverse");
    await expectNoHorizontalOverflow(page);
    await page
      .getByRole("button", { name: "Minting settings", exact: true })
      .click();
    const settings = page.getByRole("dialog", { name: "Minting settings" });
    await expect(
      settings.getByRole("group", { name: "Edition Preference" })
    ).toContainText("Cards 2–3 x10 · Card 4 onward est. x5");
    await expectNoHorizontalOverflow(page);

    forecast = 7;
    await loadSubscriptions();
    await expect(
      upcoming.getByText("Estimated airdrop ×7", { exact: true })
    ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      upcoming.getByText("Eligibility x10", { exact: true })
    ).toHaveCount(2);
    await expect(
      upcoming.getByRole("group", { name: /subscription quantity/i }).last()
    ).toHaveText(/Requested\s*10/);

    cardFourNext = true;
    await page.clock.setFixedTime(new Date("2027-01-06T22:00:00Z"));
    await page.setViewportSize({ width: 1280, height: 900 });
    await loadSubscriptions();
    await expect(
      editionPreference.getByText("Eligibility x5", { exact: true })
    ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(editionPreference.getByText(/Card 4 onward/)).toHaveCount(0);
    const estimateExplanations = upcoming.getByText(
      /estimated airdrop is|on track to receive/
    );
    await expect(estimateExplanations).toHaveCount(0);
    await expect(
      upcoming.getByText("Eligibility x10", { exact: true })
    ).toBeVisible();
    await expect(
      upcoming.getByRole("group", {
        name: "Subscription quantity for The Memes #597",
      })
    ).toHaveText("10");
    await expect(
      upcoming.getByRole("group", {
        name: "Subscription quantity for The Memes #598",
      })
    ).toHaveText(/Requested\s*10\s*\/\s*5/);

    await setSubscriptionViewer(page, true);
    const writes: number[] = [];
    await page.route(
      (url) => url.pathname.endsWith("/subscription-count"),
      async (route) => {
        const { count, token_id } = route.request().postDataJSON() as {
          count: number;
          token_id: number;
        };
        expect(token_id).toBe(598);
        writes.push(count);
        cardFourRequest = count;
        await route.fulfill({ json: { count } });
      }
    );
    await page.setViewportSize({ width: 390, height: 900 });
    await loadSubscriptions();
    const cardFour = upcoming.getByRole("combobox", {
      name: "Requested quantity for The Memes #598",
      exact: true,
    });
    await expect(cardFour).toHaveValue("10", { timeout: RESPONSE_TIMEOUT_MS });
    await expect(estimateExplanations).toHaveCount(0);
    await expect(cardFour.getByRole("option", { name: "10" })).toBeDisabled();
    expect(writes).toEqual([]);
    await expectNoHorizontalOverflow(page);
    await cardFour.selectOption("5");
    await expect.poll(() => writes).toEqual([5]);
    await loadSubscriptions();
    await expect(cardFour).toHaveValue("5");
    await expect(cardFour.getByRole("option", { name: "10" })).toHaveCount(0);
    expect(writes).toEqual([5]);
  });

  test("refreshes stale eligibility after a rejected quantity edit", async ({
    page,
    context,
  }, testInfo) => {
    testInfo.skip(
      !testInfo.project.name.startsWith("web-"),
      "Exercises the profile subscription selector on the web."
    );
    test.setTimeout(240000);
    await hideNextDevOverlay(context);
    await setSubscriptionViewer(page, true);
    await page.clock.setFixedTime(new Date("2027-01-02T12:00:00Z"));
    await installSubscriptionFixtures(page);

    const postedCounts: number[] = [];
    const detailsRefreshes: string[] = [];
    const upcomingRefreshes: string[] = [];
    const drop = { token_id: 596, mint_at: new Date("2027-01-04T15:40:00Z") };
    await page.route(
      (url) => url.pathname.includes("/subscriptions/consolidation/coverage/"),
      async (route) => {
        const refreshed = postedCounts.length > 0;
        await route.fulfill({
          json: coverageFor({
            mode: Mode.Manual,
            status: refreshed ? Status.Covered : Status.ActionRequired,
            eligibility_count: refreshed ? 5 : 10,
            balance_eth: "0.32645",
            mint_capacity: 5,
            allocated_mints: 5,
            fully_funded_drops: refreshed ? 1 : 0,
            funded_through: refreshed ? drop : null,
            next_unfunded: refreshed
              ? null
              : {
                  ...unfunded(596, null),
                  ...drop,
                  source: Source.Manual,
                  requested_mints: 7,
                  funded_mints: 5,
                },
          }),
        });
      }
    );
    await page.route(
      (url) => url.pathname.includes("/subscriptions/consolidation/details/"),
      async (route) => {
        const refresh = new URL(route.request().url()).searchParams.get(
          "refresh"
        );
        if (refresh) detailsRefreshes.push(refresh);
        await route.fulfill({
          json: {
            balance: 0.32645,
            automatic: false,
            subscribe_all_editions: false,
            subscription_eligibility_count:
              postedCounts.length && refresh ? 5 : 10,
          },
        });
      }
    );
    await page.route(
      (url) =>
        url.pathname.includes("/subscriptions/consolidation/upcoming-memes/"),
      async (route) => {
        const refresh = new URL(route.request().url()).searchParams.get(
          "refresh"
        );
        if (refresh) upcomingRefreshes.push(refresh);
        await route.fulfill({
          json: [
            {
              token_id: 596,
              contract: SUBSCRIPTION_CONTRACT,
              subscribed: true,
              subscribed_count: 7,
              eligibility_count: postedCounts.length && refresh ? 5 : 10,
              eligibility_is_estimate: false,
            },
          ],
        });
      }
    );
    await page.route(
      (url) => url.pathname.endsWith("/subscription-count"),
      async (route) => {
        const { count } = route.request().postDataJSON() as { count: number };
        postedCounts.push(count);
        await route.fulfill({
          status: 400,
          json: {
            code: "OVER_ELIGIBILITY",
            error: "Eligibility count for Meme #596 is 5.",
          },
        });
      }
    );
    await page.goto("/playwright/subscriptions", {
      waitUntil: "domcontentloaded",
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });

    const upcoming = page.getByRole("region", { name: "Upcoming Drops" });
    const quantity = upcoming.getByRole("combobox", {
      name: "Requested quantity for The Memes #596",
    });
    await expect(quantity).toHaveValue("7", { timeout: RESPONSE_TIMEOUT_MS });
    await expect(upcoming).toContainText("Next unfunded The Memes #596");
    await expect(
      quantity.getByRole("option", { name: "10", exact: true })
    ).toBeEnabled();
    await quantity.focus();
    await expect(quantity).toBeFocused();
    await quantity.selectOption("9");

    await expect(
      upcoming.getByText("Eligibility x5", { exact: true })
    ).toBeVisible();
    await expect(upcoming).toContainText("Funded through The Memes #596");
    await expect(quantity).toHaveValue("7");
    await expect(quantity).toBeFocused();
    await expect(
      upcoming.getByText("Requested", { exact: true })
    ).toBeVisible();
    await expect(
      quantity.getByRole("option", { name: "5", exact: true })
    ).toBeEnabled();
    await expect(
      quantity.getByRole("option", { name: "7", exact: true })
    ).toBeDisabled();
    await expect(
      quantity.getByRole("option", { name: "9", exact: true })
    ).toHaveCount(0);
    expect(postedCounts).toEqual([9]);
    expect(detailsRefreshes).toHaveLength(1);
    expect(upcomingRefreshes).toEqual(detailsRefreshes);
  });

  for (const owner of [true, false]) {
    test(`keeps subscription states clear as ${owner ? "owner" : "visitor"}`, async ({
      page,
      context,
    }, testInfo) => {
      test.setTimeout(240000);
      await hideNextDevOverlay(context);
      await page.clock.install({ time: new Date("2026-11-16T10:00:00Z") });
      await page.clock.setFixedTime(new Date("2026-11-16T10:00:00Z"));
      await setSubscriptionViewer(page, owner);
      await installSubscriptionFixtures(page);
      let current: (typeof states)[number][1] = states[0]![1];
      let finalResponse: Promise<void> | undefined;
      await page.route(
        (url) =>
          url.pathname.includes("/subscriptions/consolidation/coverage/"),
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          if (current === "loading") return;
          if (current === "error") {
            await route.fulfill({
              status: 503,
              json: { error: "Unavailable" },
            });
            return;
          }
          await route.fulfill({ json: coverageFor(current) });
        }
      );
      await page.route(
        (url) => url.pathname.includes("/subscriptions/consolidation/details/"),
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          const coverage = coverageFor(
            typeof current === "string" ? {} : current
          );
          await route.fulfill({
            json: {
              balance: Number(coverage.balance_eth),
              automatic: coverage.mode === Mode.Automatic,
              subscribe_all_editions: coverage.subscribe_all_editions,
              subscription_eligibility_count: coverage.eligibility_count,
              last_update: Date.parse("2026-11-16T09:00:00Z"),
            },
          });
        }
      );
      await page.route(
        (url) =>
          url.pathname.includes("/subscriptions/consolidation/upcoming-memes/"),
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          const coverage = coverageFor(
            typeof current === "string" ? {} : current
          );
          await route.fulfill({
            json: [575, 576, 577, 578, 579].map((token_id) => ({
              token_id,
              contract: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
              subscribed:
                coverage.status !== Status.NoUpcomingSelections &&
                (coverage.mode !== Mode.Manual || token_id === 575),
              subscribed_count: coverage.subscribe_all_editions
                ? coverage.eligibility_count
                : 1,
            })),
          });
        }
      );
      await page.route(
        (url) => url.pathname.includes("/subscriptions/consolidation/final/"),
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          if (finalResponse) await finalResponse;
          const activeName = states.find(([, data]) => data === current)?.[0];
          const tuple = new URL(route.request().url()).pathname.match(
            /\/final\/([^/]+)\/([^/]+)\/(\d+)$/
          );
          if (
            !tuple ||
            tuple[1] !== SUBSCRIPTION_PROFILE_KEY ||
            tuple[2]?.toLowerCase() !== SUBSCRIPTION_CONTRACT ||
            ![575, 576, 577, 578, 579].includes(Number(tuple[3])) ||
            (activeName === "mint-paid" && Number(tuple[3]) !== 575)
          ) {
            await route.fulfill({
              status: 409,
              json: { error: "Unexpected final-payment fixture tuple" },
            });
            return;
          }
          if (activeName === "mint-payment-loading") return;
          if (activeName === "mint-payment-error") {
            await route.fulfill({
              status: 503,
              json: { error: "Unavailable" },
            });
            return;
          }
          if (activeName === "mint-paid") {
            await route.fulfill({
              json: {
                consolidation_key: SUBSCRIPTION_PROFILE_KEY,
                contract: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
                token_id: 575,
                subscribed_count: 1,
                redeemed_count: 1,
                balance: 0.06529,
                phase: "Phase 0",
                phase_position: 67,
                phase_subscriptions: 100,
                airdrop_address: "0x0000000000000000000000000000000000000529",
              },
            });
          } else {
            await route.fulfill({ status: 404, json: { error: "Not found" } });
          }
        }
      );
      await page.route(
        (url) =>
          /\/distributions\/[^/]+\/\d+\/wallet-allocations$/.test(url.pathname),
        async (route) => {
          if (route.request().method() !== "GET") return route.fallback();
          const url = new URL(route.request().url());
          if (
            url.searchParams.get("wallet") !== SUBSCRIPTION_PROFILE_KEY ||
            !url.pathname.toLowerCase().includes(`/${SUBSCRIPTION_CONTRACT}/`)
          ) {
            await route.fulfill({
              status: 400,
              json: {
                error: "Unexpected publication fixture wallet or contract",
              },
            });
            return;
          }
          await route.fulfill({
            json: {
              has_distribution: url.pathname.endsWith(
                "/575/wallet-allocations"
              ),
              allocations: [],
            },
          });
        }
      );
      const subscriptionReads: string[] = [];
      page.on("request", (request) => {
        if (
          new URL(request.url()).pathname.includes(
            "/subscriptions/consolidation/"
          )
        )
          subscriptionReads.push(request.url());
      });
      const onlyState = process.env["SUBSCRIPTION_AUDIT_STATE"];
      if (onlyState && !states.some(([name]) => name === onlyState)) {
        throw new Error(
          `Unknown subscription audit state ${onlyState}. Valid states: ${states.map(([name]) => name).join(", ")}`
        );
      }
      if (testInfo.project.name === "capacitor-ios-sim") {
        await page.goto("/playwright/subscriptions");
        await expect(page).toHaveURL(/\/playwright$/, {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        });
        await expect(
          page.getByRole("region", {
            name: "Subscription minting",
            exact: true,
          })
        ).toHaveCount(0);
        expect(subscriptionReads).toEqual([]);
        await page
          .getByRole("navigation", { name: "Identity sections", exact: true })
          .screenshot({
            path: testInfo.outputPath(
              `${phase}-ios-gate-${owner ? "owner" : "visitor"}.png`
            ),
          });
        return;
      }
      const cases = onlyState
        ? states.filter(([name]) => name === onlyState)
        : fullAudit
          ? states
          : states.filter(([name]) =>
              [
                "not-set-up",
                "no-selections",
                "covered",
                "zero-funded",
                "one-funded",
                "plan-top-up",
                "running-low",
                "no-deadline",
                "partial-editions",
                "deadline-passed",
                "forecast-cap",
                "mint-paid",
                "mint-payment-error",
                "mint-payment-loading",
                "zoku-manual",
                "unknown",
                "loading",
                "api-error",
              ].includes(name)
            );
      for (const [name, data] of cases) {
        current = data;
        await page.clock.setFixedTime(
          new Date(
            name === "deadline-passed"
              ? "2026-11-16T14:31:00Z"
              : "2026-11-16T10:00:00Z"
          )
        );
        const loading = data === "loading" || name === "mint-payment-loading";
        const paymentRequest =
          name === "mint-payment-loading"
            ? page.waitForRequest((request) =>
                new URL(request.url()).pathname.endsWith(
                  `/subscriptions/consolidation/final/${SUBSCRIPTION_PROFILE_KEY}/${SUBSCRIPTION_CONTRACT}/575`
                )
              )
            : undefined;
        await page.goto("/playwright/subscriptions", {
          waitUntil: "domcontentloaded",
          timeout: 120000,
        });
        if (paymentRequest) await paymentRequest;
        const overview = page
          .getByRole("region", { name: "Subscription minting", exact: true })
          .locator("#profile-subscriptions-overview");
        await expect(overview).toBeVisible({ timeout: 60000 });
        if (loading) {
          await expect(
            overview.getByRole("heading", {
              name: "Loading subscription coverage",
            })
          ).toBeVisible();
          await expect(
            overview.getByText("Action required", { exact: true })
          ).toHaveCount(0);
          await expect(
            overview.getByRole("button", { name: "Top up", exact: true })
          ).toHaveCount(0);
        } else if (data === "error")
          await expect(
            overview.getByRole("heading", { name: "Coverage unavailable" })
          ).toBeVisible();
        else {
          const headline = overview.getByRole("heading", { level: 2 });
          await expect(headline).toBeVisible();
          await expect(headline).not.toHaveText(
            "Loading subscription coverage",
            { timeout: RESPONSE_TIMEOUT_MS }
          );
          if (name === "forecast-cap") {
            await expect(headline).toHaveText(
              phase === "before" ? "24 drops funded" : "Next 24 drops funded"
            );
            await expect(
              overview.getByText(/Funded (at least )?through/)
            ).toHaveText(
              phase === "before"
                ? "Funded through The Memes #598 · Jan 1, 2027"
                : "Funded at least through The Memes #598 · Jan 1, 2027"
            );
          }
          if (phase !== "before" && name === "mint-paid")
            await expect(headline).toHaveText("Subscription paid");
          if (phase !== "before" && name === "mint-payment-error") {
            await expect(headline).toHaveText("Coverage unavailable");
            await expect(
              overview.getByText(
                "This subscription could not be checked. It will be checked again shortly.",
                { exact: true }
              )
            ).toBeVisible();
            await expect(headline).not.toContainText("isn’t covered");
          }
          if (
            phase !== "before" &&
            ["zero-funded", "no-deadline"].includes(name)
          ) {
            await expect(headline).toHaveText(
              owner
                ? "Today’s mint isn’t covered"
                : "The Memes #575 isn’t covered"
            );
            await expect(
              overview.getByText(
                /deadline is not available|deadline unknown|is not fully funded\./i
              )
            ).toHaveCount(0);
          }
          if (phase !== "before" && name === "partial-editions") {
            await expect(headline).toHaveText(
              owner
                ? "Today’s mint isn’t fully covered"
                : "The Memes #575 isn’t fully covered"
            );
            await expect(
              overview.getByText("1 of 3 editions funded", { exact: true })
            ).toHaveCount(owner ? 0 : 1);
            if (owner)
              await expect(overview.getByText(/Top up by/)).toHaveText(
                "Top up by Nov 16, 2026, 14:30 UTC to receive the remaining 2 editions of The Memes #575."
              );
          }
          if (phase !== "before" && name === "one-funded") {
            await expect(
              overview.getByText("Running low", { exact: true })
            ).toBeVisible();
            await expect(
              overview.getByText("Action required", { exact: true })
            ).toHaveCount(0);
            await expect(
              overview.getByRole("link", {
                name: "The Memes #575",
                exact: true,
              })
            ).toBeVisible();
            if (owner)
              await expect(overview.getByText(/Top up by/)).toHaveText(
                "Top up by Nov 17, 2026, 14:30 UTC to receive The Memes #576."
              );
            else
              await expect(
                overview.getByRole("link", {
                  name: "The Memes #576",
                  exact: true,
                })
              ).toBeVisible();
          }
          if (phase !== "before" && name === "deadline-passed") {
            await expect(
              overview.getByText("Deadline passed", { exact: true })
            ).toBeVisible();
            if (owner)
              await expect(overview.getByText(/Top-up deadline:/)).toHaveText(
                "Top-up deadline: Nov 16, 2026, 14:30 UTC."
              );
          }
          if (
            phase !== "before" &&
            [
              "zoku-manual",
              "one-funded",
              "plan-top-up",
              "running-low",
            ].includes(name)
          )
            await expect(
              page
                .getByRole("region", {
                  name: "Subscription minting",
                  exact: true,
                })
                .locator("#profile-subscriptions-overview-description")
            ).toHaveCount(0);
          await expect(
            overview.getByText("Forecast use", { exact: true })
          ).toBeVisible();
        }
        if (!loading)
          await expect(
            overview.getByRole("button", { name: "Top up", exact: true })
          ).toHaveCount(
            owner &&
              (phase === "before" ||
                !["not-set-up", "deadline-passed"].includes(name))
              ? 1
              : 0
          );
        if (!loading)
          await expect(
            page
              .getByRole("region", {
                name: "Subscription minting",
                exact: true,
              })
              .locator('#profile-subscriptions-overview [aria-busy="true"]')
          ).toHaveCount(0, { timeout: RESPONSE_TIMEOUT_MS });
        if (phase !== "before" && name === "no-selections" && owner) {
          // Compare both positions in one layout, even if content above moves.
          const geometry = await overview
            .getByRole("link", { name: "Choose drops", exact: true })
            .evaluate((link) => {
              const panels = link
                .closest("#profile-subscriptions-overview")
                ?.querySelectorAll("#subscription-overview-actions");
              if (panels?.length !== 1 || !panels[0]) {
                throw new Error("Expected one subscription metrics panel");
              }
              const measure = (element: Element) => {
                if (getComputedStyle(element).visibility !== "visible") {
                  throw new Error("Subscription control is hidden");
                }
                const { top, bottom, width, height } =
                  element.getBoundingClientRect();
                return { top, bottom, width, height };
              };
              return { choose: measure(link), figures: measure(panels[0]) };
            });
          const { choose, figures } = geometry;
          const diagnostic = JSON.stringify(geometry);
          for (const rect of [choose, figures]) {
            expect(rect.width, diagnostic).toBeGreaterThan(0);
            expect(rect.height, diagnostic).toBeGreaterThan(0);
          }
          if ((page.viewportSize()?.width ?? 1280) < 640) {
            await expect(
              overview.getByRole("heading", {
                name: "No upcoming drops selected",
                exact: true,
              })
            ).toHaveCSS("font-size", "20px");
            expect(choose.top, diagnostic).toBeGreaterThanOrEqual(
              figures.bottom + 19
            );
            await overview
              .getByRole("button", { name: "Forecast use", exact: true })
              .focus();
            await page.keyboard.press("Tab");
            await expect(
              overview.getByRole("link", { name: "Choose drops", exact: true })
            ).toBeFocused();
          } else {
            expect(choose.bottom, diagnostic).toBeLessThanOrEqual(figures.top);
            await overview
              .getByRole("link", { name: "Choose drops", exact: true })
              .focus();
            for (const name of ["Top up", "Refresh balance", "Forecast use"]) {
              await page.keyboard.press("Tab");
              await expect(
                overview.getByRole("button", { name, exact: true })
              ).toBeFocused();
            }
          }
        }
        if (
          phase !== "before" &&
          name === "covered" &&
          (page.viewportSize()?.width ?? 1280) < 768
        ) {
          const upcoming = page.getByRole("region", {
            name: "Upcoming Drops",
            exact: true,
          });
          const drop = upcoming.getByRole("link", {
            name: "The Memes #576",
            exact: true,
          });
          await expect(drop).toBeVisible();
          const row = upcoming
            .getByRole("link", { name: "The Memes #576", exact: true })
            .locator(
              "xpath=ancestor::div[contains(@class, 'tw-@container/drop-row')]"
            );
          if (owner) await expect(row.getByRole("combobox")).toBeEnabled();
          else
            await expect(
              row.getByRole("group", {
                name: "Subscription quantity for The Memes #576",
                exact: true,
              })
            ).toBeVisible();
          const geometry = await drop.evaluate((link) => {
            const grid = link.parentElement!.parentElement!;
            const date = grid.querySelector("time")!;
            const metadata = date.parentElement!;
            const controls =
              grid.querySelector('[role="switch"]')?.closest("label")
                ?.parentElement ??
              grid.querySelector("fieldset")?.parentElement;
            const dateRect = date.getBoundingClientRect();
            const metadataRect = metadata.getBoundingClientRect();
            const controlRect = controls!.getBoundingClientRect();
            const name = link.getBoundingClientRect();
            const gridRect = grid.getBoundingClientRect();
            return {
              visibleDate: date.innerText,
              dateTime: date.getAttribute("datetime"),
              dateHeight: dateRect.height,
              metadataTop: metadataRect.top,
              metadataBottom: metadataRect.bottom,
              nameTop: name.top,
              nameBottom: name.bottom,
              nameRight: name.right,
              controlsCenter: controlRect.y + controlRect.height / 2,
              controlsTop: controlRect.top,
              controlsLeft: controlRect.left,
              controlsRight: controlRect.right,
              metadataRight: metadataRect.right,
              gridRight: gridRect.right,
              leadingWidth:
                grid.previousElementSibling?.getBoundingClientRect().width ?? 0,
              nameFont: getComputedStyle(link.parentElement!).fontSize,
              dateFont: getComputedStyle(date).fontSize,
            };
          });
          expect(geometry.leadingWidth).toBe(48);
          expect(geometry.nameFont).toBe("15px");
          expect(geometry.dateFont).toBe("13px");
          expect(geometry.dateHeight).toBeLessThanOrEqual(18);
          expect(geometry.nameTop).toBeLessThan(geometry.metadataTop);
          expect(geometry.metadataRight).toBeLessThanOrEqual(
            geometry.gridRight
          );
          expect(geometry.controlsRight).toBeLessThanOrEqual(
            geometry.gridRight
          );
          if (geometry.controlsTop < geometry.metadataTop) {
            expect(
              Math.abs(
                (geometry.nameTop + geometry.nameBottom) / 2 -
                  geometry.controlsCenter
              )
            ).toBeLessThanOrEqual(1);
            expect(geometry.nameRight).toBeLessThanOrEqual(
              geometry.controlsLeft
            );
          } else {
            expect(geometry.controlsTop).toBeGreaterThanOrEqual(
              geometry.metadataBottom
            );
          }
          const instant = new Date(geometry.dateTime!);
          const fullDate = new Intl.DateTimeFormat("en-US", {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          }).format(instant);
          expect(geometry.visibleDate).toBe(
            new Intl.DateTimeFormat("en-US", {
              weekday: "short",
              timeZone: "UTC",
            }).format(instant)
          );
          const dateColumn = upcoming.getByRole("button", {
            name: fullDate,
            exact: true,
          });
          await dateColumn.focus();
          await expect(
            page.getByRole("tooltip", { name: fullDate })
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await dateColumn.blur();
          await dateColumn.tap();
          await expect(
            page.getByRole("tooltip", { name: fullDate })
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await dateColumn.blur();
          if (owner) {
            const mintingRow = upcoming
              .getByRole("button", { name: "Minting Today", exact: true })
              .locator(
                "xpath=ancestor::div[contains(@class, 'tw-@container/drop-row')]"
              );
            await expect(mintingRow.getByRole("switch")).toBeDisabled();
            await expect(
              mintingRow.getByText("No changes allowed on minting day", {
                exact: true,
              })
            ).toBeVisible();
            expect(
              await drop.evaluate(
                (link) =>
                  link.parentElement!.parentElement!.querySelector("select")
                    ?.disabled
              )
            ).toBe(false);
          }
          await upcoming.screenshot({
            path: testInfo.outputPath(
              `compact-drops-${owner ? "owner" : "visitor"}.png`
            ),
            animations: "disabled",
          });
          await upcoming
            .getByRole("button", { name: "Show More", exact: true })
            .click();
          const expanded =
            (page.viewportSize()?.width ?? 1280) < 640
              ? page.getByRole("dialog", {
                  name: "Upcoming Drops",
                  exact: true,
                })
              : upcoming;
          await expect(
            expanded.getByRole("link", { name: "The Memes #579", exact: true })
          ).toBeVisible();
          await expanded
            .getByRole("button", { name: "Show Less", exact: true })
            .click();
          await expect(
            upcoming.getByRole("button", { name: "Show More", exact: true })
          ).toBeVisible();
        }
        if (
          phase !== "before" &&
          name === "covered" &&
          (page.viewportSize()?.width ?? 1280) >= 768
        ) {
          const drop = page.getByRole("link", {
            name: "The Memes #576",
            exact: true,
          });
          await expect(drop).toBeVisible();
          const desktop = await drop.evaluate((link) => {
            const grid = link.parentElement!.parentElement!;
            const date = grid.querySelector("time")!;
            return {
              date: date.innerText,
              dateFont: getComputedStyle(date).fontSize,
              nameFont: getComputedStyle(link.parentElement!).fontSize,
              dateFirst:
                date.getBoundingClientRect().bottom <=
                link.getBoundingClientRect().top,
              leadingWidth:
                grid.previousElementSibling?.getBoundingClientRect().width ?? 0,
            };
          });
          expect(desktop.date).toMatch(/\d{4}/);
          expect(desktop.dateFont).toBe("16px");
          expect(desktop.nameFont).toBe("14px");
          expect(desktop.dateFirst).toBe(true);
          expect(desktop.leadingWidth).toBe(0);
        }
        if (
          phase !== "before" &&
          name === "mint-paid" &&
          (page.viewportSize()?.width ?? 1280) < 768
        ) {
          const upcoming = page.getByRole("region", {
            name: "Upcoming Drops",
            exact: true,
          });
          const more = upcoming.getByRole("button", {
            name: "More",
            exact: true,
          });
          await expect(more).toHaveAttribute("aria-expanded", "false");
          if (!owner) {
            const alignment = await more.evaluate((button) => {
              const grid = button.parentElement!;
              const name = grid.querySelector("a")!.getBoundingClientRect();
              const controls = grid
                .querySelector("fieldset")!
                .parentElement!.getBoundingClientRect();
              const more = button.getBoundingClientRect();
              return {
                nameBottom: name.bottom,
                moreTop: more.top,
                controlsBottom: controls.bottom,
                moreWidth: more.width,
                gridWidth: grid.getBoundingClientRect().width,
              };
            });
            expect(alignment.moreTop).toBeGreaterThanOrEqual(
              alignment.nameBottom
            );
            expect(alignment.moreTop).toBeGreaterThanOrEqual(
              alignment.controlsBottom
            );
            expect(alignment.moreWidth).toBeCloseTo(alignment.gridWidth, 0);
          }
          await more.click();
          await expect(more).toHaveAttribute("aria-expanded", "true");
          await expect(
            upcoming.getByText("Subscription Count: x1", { exact: true })
          ).toBeVisible();
          await more.click();
          await expect(more).toHaveAttribute("aria-expanded", "false");
        }
        await expectNoHorizontalOverflow(page);
        await overview.screenshot({
          path: testInfo.outputPath(
            `${phase}-${owner ? "owner" : "visitor"}-${name}.png`
          ),
          animations: "disabled",
        });
        if (name === "zoku-manual")
          await page.screenshot({
            path: testInfo.outputPath(
              `${phase}-${owner ? "owner" : "visitor"}-full-page.png`
            ),
            fullPage: true,
            animations: "disabled",
          });
        if (phase !== "before" && owner && name === "not-set-up") {
          await overview
            .getByRole("link", { name: "Set up", exact: true })
            .click();
          const settings = page
            .getByRole("region", { name: "Minting settings", exact: true })
            .or(
              page.getByRole("dialog", {
                name: "Minting settings",
                exact: true,
              })
            );
          await expect(
            settings.getByRole("heading", {
              name: "Minting settings",
              exact: true,
            })
          ).toBeFocused();
          await page.keyboard.press("Escape");
        }
        if (phase !== "before" && owner && name === "deadline-passed") {
          await overview
            .getByRole("link", { name: "View history", exact: true })
            .click();
          const history = page
            .getByRole("region", { name: "Subscription History", exact: true })
            .or(
              page.getByRole("dialog", {
                name: "Subscription History",
                exact: true,
              })
            );
          await expect(
            history.getByRole("heading", {
              name: "Subscription History",
              exact: true,
            })
          ).toBeFocused();
          await page.keyboard.press("Escape");
          const future = overview.getByRole("button", {
            name: "Top up for future drops",
            exact: true,
          });
          await future.click();
          await expect(
            page
              .getByRole("dialog", { name: "Top up", exact: true })
              .getByRole("heading", { name: "Top up", exact: true })
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(future).toBeFocused();
        }
        if (phase !== "before" && owner && name === "zero-funded") {
          let releaseFinal!: () => void;
          finalResponse = new Promise<void>((resolve) => {
            releaseFinal = resolve;
          });
          const previousReads = subscriptionReads.filter((url) =>
            url.includes("/final/")
          ).length;
          const heading = overview.getByRole("heading", { level: 2 });
          await heading.focus();
          await page.clock.setFixedTime(new Date("2026-11-16T14:30:01Z"));
          await page.clock.fastForward("04:31:00");
          await expect
            .poll(
              () =>
                subscriptionReads.filter((url) => url.includes("/final/"))
                  .length
            )
            .toBeGreaterThan(previousReads);
          await expect(heading).toHaveText("Loading subscription coverage");
          await expect(heading).toBeFocused();
          await expect(
            overview.getByText("Deadline passed", { exact: true })
          ).toHaveCount(0);
          releaseFinal();
          finalResponse = undefined;
          await expect(
            overview.getByText("Deadline passed", { exact: true })
          ).toBeVisible();
          await expect(heading).toBeFocused();
          expect(
            subscriptionReads.filter((url) => url.includes("/final/")).length
          ).toBeGreaterThan(previousReads);
        }
      }
      if (phase === "before") return;
      current = states.find(([name]) => name === "zoku-manual")![1];
      await page.goto("/playwright/subscriptions");
      const overview = page
        .getByRole("region", { name: "Subscription minting", exact: true })
        .locator("#profile-subscriptions-overview");
      await expect(
        overview.getByText("All selected drops in this forecast are funded.")
      ).toHaveCount(0);
      await expect(
        overview.getByText("Covered", { exact: true })
      ).toBeVisible();
      // Bring the complete card above the native bottom navigation before input.
      await overview.scrollIntoViewIfNeeded();
      const forecast = overview.getByRole("button", {
        name: "Forecast use",
        exact: true,
      });
      const tooltip = page
        .getByRole("tooltip")
        .filter({ hasText: "Projected from current eligibility" });
      await test.step("open forecast by keyboard and dismiss with Escape", async () => {
        await forecast.focus();
        await expect(forecast).toBeFocused();
        await forecast.press("Enter");
        await expect(tooltip).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(tooltip).toBeHidden();
      });
      if (testInfo.project.use.hasTouch) {
        await test.step("open forecast by touch and dismiss outside", async () => {
          // Begin the touch check outside the still-focused keyboard anchor.
          await overview.getByRole("heading", { name: "1 drop funded" }).tap();
          await forecast.tap();
          await expect(tooltip).toBeVisible();
          await overview.getByRole("heading", { name: "1 drop funded" }).tap();
          await expect(tooltip).toBeHidden();
        });
      }
      await test.step("open forecast by hover", async () => {
        await forecast.hover();
        await expect(tooltip).toBeVisible();
        await tooltip.screenshot({
          path: testInfo.outputPath("forecast-tooltip.png"),
        });
      });
      await page.keyboard.press("Escape");
      if (owner) {
        const topUp = overview.getByRole("button", {
          name: "Top up",
          exact: true,
        });
        await topUp.focus();
        await expect(topUp).toBeFocused();
        await topUp.press("Enter");
        const dialog = page.getByRole("dialog", {
          name: "Top up",
          exact: true,
        });
        await expect(
          dialog.getByRole("heading", { name: "Top up", exact: true })
        ).toBeVisible();
        const connect = dialog.getByRole("button", {
          name: "Connect Wallet",
          exact: true,
        });
        await expect(connect).toBeEnabled();
        await dialog.getByRole("radio", { name: "Other", exact: true }).check();
        await dialog.getByRole("spinbutton").fill("2");
        await expect(dialog.getByRole("status")).toHaveText("0.13058 ETH");
        await expect(connect).toBeEnabled();
        await page
          .getByRole("dialog", { name: "Top up", exact: true })
          .locator('[id^="headlessui-dialog-panel-"]')
          .screenshot({
            path: testInfo.outputPath("top-up-options.png"),
          });
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(topUp).toBeFocused();
      }
      await expectAxeClean(page, {
        include: ["#profile-subscriptions-overview"],
      });
      current = "error";
      await page.clock.setFixedTime(new Date("2026-11-16T10:02:00Z"));
      await page.evaluate(() => {
        window.dispatchEvent(new Event("offline"));
        window.dispatchEvent(new Event("online"));
      });
      const notice = page
        .getByRole("status")
        .filter({ hasText: "Last updated" });
      await expect(notice).toBeVisible();
      await expect(
        notice.getByRole("button", { name: "Refresh coverage" })
      ).toHaveCount(owner ? 1 : 0);
      await notice.screenshot({
        path: testInfo.outputPath(`stale-${owner ? "owner" : "visitor"}.png`),
      });
      if (owner) {
        current = {
          ...coverageFor(
            states.find(
              ([name]) => name === "zoku-manual"
            )![1] as Partial<ApiSubscriptionCoverage>
          ),
          balance_eth: "0.13058",
          mint_capacity: 2,
        };
        await notice.getByRole("button", { name: "Refresh coverage" }).click();
        await expect(notice).toBeHidden();
        await expect(overview.getByText(/0\.13058\s*ETH/)).toBeVisible();
      }
      for (const width of [320, 768, 1023, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalOverflow(page);
        await expect(
          overview.getByRole("heading", { name: "1 drop funded" })
        ).toBeVisible();
      }
    });
  }
});
