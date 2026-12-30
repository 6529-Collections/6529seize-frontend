import type { Locator, Page } from "@playwright/test";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import {
  CollectedCollectionType,
  type CollectedCard,
} from "@/entities/IProfile";
import {
  expectPersonalCollectedActionsAbsent,
  expectProfileTouchTarget,
} from "./profileReadonlyHelpers";
import { routeAppKitHostedReads } from "../support/appKitHostedReads";
import { expectUrlState } from "../support/urlState";
import {
  installSurfaceSimulation,
  isCapacitorSimulationProject,
} from "../support/surfaceSimulation";
import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
} from "../testHelpers";
import {
  getSandboxApiOrigin,
  hideNextDevOverlay,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

const WALLET = "0x0000000000000000000000000000000000000529";
const PROFILE_ID = "00000000-0000-4000-8000-000000000531";
const LONG_ABOUT = Array.from(
  { length: 10 },
  (_, i) => `Line ${i + 1}: collecting art and sharing ideas.`
).join("\n");

async function seedSession(page: Page, role: string | null = null) {
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url"
    ),
    Buffer.from(
      JSON.stringify({ sub: WALLET, role, exp: 2000000000 })
    ).toString("base64url"),
    "",
  ].join(".");
  await page.addInitScript(
    ({ address, jwt, role, profileId }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      localStorage.setItem("6529-wallet-active-address", address);
      localStorage.setItem(
        "6529-wallet-accounts",
        JSON.stringify([
          {
            address,
            jwt,
            role,
            refreshToken: null,
            authSessionVersion: "v2",
            profileId,
            profileHandle: "playwright",
          },
        ])
      );
    },
    { address: WALLET, jwt, role, profileId: PROFILE_ID }
  );
}

async function seedGettingStartedSession(page: Page, arrival = false) {
  await seedSession(page);
  await page.addInitScript((shouldArrive) => {
    // Represent the successful creation session while keeping reload/dismiss real.
    const fixtureKey = "playwright-getting-started-session-seeded";
    if (sessionStorage.getItem(fixtureKey)) return;
    sessionStorage.setItem(fixtureKey, "true");
    sessionStorage.setItem(
      "identity-getting-started-created-profile:playwright",
      "true"
    );
    if (shouldArrive) {
      sessionStorage.setItem(
        "identity-getting-started-arrival:playwright",
        "true"
      );
    }
  }, arrival);
}

async function observeGettingStartedScroll(page: Page) {
  await page.addInitScript(() => {
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      if (
        this.getAttribute("aria-label") === "Getting started with your identity"
      ) {
        const key = "playwright-guided-arrival-scrolls";
        const previous = JSON.parse(sessionStorage.getItem(key) ?? "[]");
        sessionStorage.setItem(
          key,
          JSON.stringify([
            ...previous,
            {
              behavior: typeof options === "object" ? options.behavior : null,
              block: typeof options === "object" ? options.block : null,
              focused: this.contains(document.activeElement),
              rendered: this.getClientRects().length > 0,
            },
          ])
        );
      }
      originalScrollIntoView.call(this, options);
    };
  });
}

async function getGettingStartedScrolls(page: Page) {
  return page.evaluate(async () => {
    // Let scheduled arrival effects run before asserting the absence of a repeat.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    return JSON.parse(
      sessionStorage.getItem("playwright-guided-arrival-scrolls") ?? "[]"
    ) as {
      behavior: ScrollBehavior | null;
      block: ScrollLogicalPosition | null;
      focused: boolean;
      rendered: boolean;
    }[];
  });
}

async function installHostedWalletReads(page: Page) {
  // Hosted wallet usage/discovery and contract reads are outside this fixture.
  await routeAppKitHostedReads(page);
  await page.route("https://rpc.walletconnect.org/v1/**", async (route) => {
    const payload = route.request().postDataJSON() as
      | { id: number; method: string }
      | { id: number; method: string }[];
    const respond = (call: { id: number; method: string }) => {
      expect(call.method).toBe("eth_call");
      return {
        jsonrpc: "2.0",
        id: call.id,
        error: {
          code: -32000,
          message: "Contract reads are unavailable in this profile fixture",
        },
      };
    };
    await route.fulfill({
      json: Array.isArray(payload) ? payload.map(respond) : respond(payload),
    });
  });
  await page.route("https://rpc.walletconnect.org/v1/identity/**", (route) =>
    route.fulfill({ json: { name: null, avatar: null } })
  );
}

async function finishHostedWalletInitialization(
  page: Page,
  navigate: () => Promise<unknown>
) {
  const responses = ["config", "project-limits"].map((path) =>
    page
      .waitForResponse(
        (response) => new URL(response.url()).pathname === `/appkit/v1/${path}`
      )
      .then((response) => response.finished())
  );
  await navigate();
  await Promise.all(responses);
}

async function readCurationLayoutBoxes(page: Page, ...locators: Locator[]) {
  const handles = await Promise.all(
    locators.map((locator) => locator.elementHandle())
  );
  try {
    // Read the whole layout together because hydration can shift the header
    // between separate browser commands.
    return await page.evaluate(
      (elements) =>
        elements.map((element) => {
          if (!element?.isConnected) {
            throw new Error("Curation layout changed during measurement");
          }
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        }),
      handles
    );
  } finally {
    await Promise.all(handles.map((handle) => handle?.dispose()));
  }
}

async function openOwnProfile(page: Page, expectOwnerAction = true) {
  // Exercise account-menu navigation; the direct-load test covers cold hydration.
  const activate = (control: Locator) =>
    test.info().project.use.hasTouch ? control.tap() : control.click();
  const profileLoaded = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(`/identities/${WALLET}`)
  );
  await page.goto("/about");
  await profileLoaded;
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await activate(
      page.getByRole("button", { name: "Open menu", exact: true })
    );
  }
  const nativeProfile = page.getByRole("link", {
    name: /^Open .+ profile$/,
  });
  const accountMenu = page.getByRole("button", {
    name: "Open account and profiles menu",
    exact: true,
  });
  await expect(nativeProfile.or(accountMenu)).toBeVisible();
  if (await nativeProfile.isVisible()) await activate(nativeProfile);
  else {
    await accountMenu.press("Enter");
    await activate(page.getByRole("link", { name: "Profile", exact: true }));
  }
  await page.waitForURL(/\/playwright$/, {
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  await expect(
    page.getByRole("navigation", { name: "Identity sections" })
  ).toBeVisible();
  if (expectOwnerAction) {
    await expect(
      page.getByRole("button", { name: "Edit profile", exact: true })
    ).toBeVisible();
  }
}

async function installStatements(page: Page, api: string) {
  let value: string | null = null;
  const statements = () =>
    value === null
      ? []
      : [
          {
            id: "about-statement",
            profile_id: PROFILE_ID,
            statement_group: "GENERAL",
            statement_type: "BIO",
            statement_value: value,
            statement_comment: null,
            created_at: 1713744000000,
            updated_at: null,
          },
        ];
  await page.route(`${api}/api/profiles/*/cic/statements`, async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body.statement_group).toBe("GENERAL");
      expect(body.statement_type).toBe("BIO");
      value = body.statement_value;
      await route.fulfill({ json: statements()[0] });
    } else {
      await route.fulfill({ json: statements() });
    }
  });
  await page.route(
    `${api}/api/profiles/*/cic/statements/about-statement`,
    async (route) => {
      expect(route.request().method()).toBe("DELETE");
      value = null;
      await route.fulfill({ json: {} });
    }
  );
}

async function aboutMenuButton(page: Page) {
  // The desktop editor loads on demand. Wait for the dialog before testing
  // for the narrow menu so we cannot activate the underlying About tab.
  const modal = page.getByRole("dialog", { name: "Edit profile", exact: true });
  // The portal wrapper has no box. The fixed panel contains the title.
  await expect(
    modal.getByRole("heading", { name: "Edit profile", exact: true })
  ).toBeVisible();
  return modal.getByRole("button", { name: "About", exact: true });
}

async function openAboutEditor(page: Page) {
  await page.getByRole("button", { name: "Edit profile", exact: true }).click();
  const aboutMenuItem = await aboutMenuButton(page);
  if (await aboutMenuItem.isVisible()) {
    await aboutMenuItem.click();
    // Wait for the sheet's scheduled heading focus before editing.
    await expect(
      page.getByRole("heading", { name: "Edit About", exact: true })
    ).toBeFocused();
  }
  await expect(
    page.getByRole("textbox", { name: "About statement", exact: true })
  ).toBeVisible();
}

test.describe("Profile editing @auth @medium @local-only", () => {
  // The first test opens a profile's Curations on a fresh dev server; compile
  // that route and the profile before it starts.
  test.use({ devRoutes: ["/playwright/curations", "/playwright"] });

  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Profile edits require the isolated mock API."
  );
  test.beforeEach(async ({ page, baseURL }) => {
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/memes_lite`,
      (route) =>
        route.fulfill({ json: { count: 0, data: [], next: null, page: 1 } })
    );
  });

  test("profile Curation menus group actions without changing permissions or desktop styling", async ({
    page,
    baseURL,
    hasTouch,
  }, testInfo) => {
    await hideNextDevOverlay(page.context());
    await seedSession(page);
    await installHostedWalletReads(page);
    const api = getSandboxApiOrigin(baseURL);
    const waveId = "00000000-0000-4000-8000-000000000529";
    const curationId = "profile-curation-sheet";
    const curationName =
      "Sheet review Curation with a very long name that must stay on one subtitle line without squeezing its close button";
    await page.route("**/api/drops?**", (route) => route.fulfill({ json: [] }));
    await page.route("**/api//drops?**", (route) =>
      route.fulfill({ json: [] })
    );
    const feedResponse = await page.request.get(
      `${api}/api/v2/waves/${waveId}/drops`
    );
    const feed = (await feedResponse.json()) as { drops: ApiDropV2[] };
    const sample = feed.drops[0]!;
    expect(sample).toBeTruthy();
    const posts = [
      {
        ...sample,
        id: "00000000-0000-4000-8000-000000000541",
        content: "Owner Curation sample post",
      },
      {
        ...sample,
        id: "00000000-0000-4000-8000-000000000542",
        content: "Other Curation sample post",
        author: {
          ...sample.author,
          id: "other-curation-author",
          handle: "following-artist-0",
          primary_address: "0x0000000000000000000000000000000000000530",
        },
      },
    ];
    await page.route("**/api/profiles/*/wave", (route) =>
      route.fulfill({
        json: { profile_wave_id: waveId, profile_curation_id: curationId },
      })
    );
    await page.route(`${api}/api/waves/${waveId}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: curationId,
            name: curationName,
            wave_id: waveId,
            group_id: null,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    await page.route(`**/v2/waves/${waveId}/curations/*/drops?**`, (route) =>
      route.fulfill({ json: { data: posts, page: 1, next: false } })
    );
    await page.route("**/drops/*/curations", (route) =>
      route.fulfill({
        json: [
          {
            id: curationId,
            drop_included: true,
            authenticated_user_can_curate: true,
            drop_priority_order: 1,
          },
        ],
      })
    );
    await finishHostedWalletInitialization(page, () =>
      page.goto("/playwright/curations")
    );
    const mobile = testInfo.project.name !== "web-desktop-chromium";
    const manage = page.getByRole("button", {
      name: mobile ? "Manage" : "Curation options",
      exact: true,
    });
    await expect(
      page.getByText("Owner Curation sample post", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Other Curation sample post", { exact: true })
    ).toBeVisible();
    const activate = (control: Locator) =>
      hasTouch ? control.tap() : control.click();
    await activate(manage);
    const menu = page.getByRole(mobile ? "dialog" : "menu", {
      name: mobile ? "Manage" : "Curation options",
      exact: true,
    });
    const manageLabels = [
      "Edit Curation",
      "Organize posts",
      "Choose another Curation",
      "Use another source Wave",
      "Hide from profile",
      "Delete Curation",
    ];
    await expect(
      menu.getByRole(mobile ? "button" : "menuitem", {
        name: "Organize posts",
        exact: true,
      })
    ).toBeVisible();
    const labels = (
      await menu.getByRole(mobile ? "button" : "menuitem").allTextContents()
    )
      .map((text) => text.trim())
      .filter((text) => text && text !== "Close");
    expect(labels).toEqual(manageLabels);
    const sections = menu.getByText(/^(This Curation|Shown on profile)$/);
    await expect(sections).toHaveText(["This Curation", "Shown on profile"]);
    await expect(menu.getByRole("separator")).toHaveCount(1);
    for (const name of manageLabels) {
      const action = menu.getByRole(mobile ? "button" : "menuitem", {
        name,
        exact: true,
      });
      await expect(action).toBeEnabled();
      await expect(action).toHaveCSS("font-size", mobile ? "15px" : "16px");
      const icon = menu
        .getByRole(mobile ? "button" : "menuitem", { name, exact: true })
        .locator("svg");
      await expect(icon).toHaveCount(mobile ? 1 : 0);
      if (mobile) {
        await expect(action).toHaveCSS("min-height", "48px");
        await expect(action).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        await expect(action).toHaveCSS("border-radius", "12px");
        await expect(icon).toHaveCSS("width", "20px");
      }
    }
    if (mobile) {
      await expect(sections.first()).toHaveCSS("font-size", "11px");
      const editIcon = await menu
        .getByRole("button", { name: "Edit Curation", exact: true })
        .locator("svg")
        .boundingBox();
      const sectionBox = await sections.first().boundingBox();
      expect(Math.abs(sectionBox!.x - editIcon!.x)).toBeLessThanOrEqual(1);
      const remove = menu.getByRole("button", {
        name: "Delete Curation",
        exact: true,
      });
      expect(
        await menu
          .getByRole("button", { name: "Delete Curation", exact: true })
          .locator("svg")
          .evaluate((node) => getComputedStyle(node).color)
      ).toBe(await remove.evaluate((node) => getComputedStyle(node).color));
      await page.screenshot({
        path: testInfo.outputPath("profile-curation-manage-sheet.png"),
        animations: "disabled",
        scale: "css",
      });
      await activate(menu.getByRole("button", { name: "Close", exact: true }));
    } else await page.keyboard.press("Escape");
    await expect(manage).toBeFocused();

    for (const [content, author] of [
      ["Owner Curation sample post", true],
      ["Other Curation sample post", false],
    ] as const) {
      const card = page
        .getByRole("article")
        .filter({ has: page.getByText(content, { exact: true }) });
      const trigger = card.getByRole("button", {
        name: "Post actions",
        exact: true,
      });
      const actions = page.getByRole(mobile ? "dialog" : "menu", {
        name: "Post actions",
        exact: true,
      });
      const openOriginal = actions.getByRole(mobile ? "button" : "menuitem", {
        name: "Open original Wave",
        exact: true,
      });
      // masonic sets pointer-events: none on the grid just after each scroll,
      // so a tap right after scrolling a card into view can miss. Retry it.
      await expect(async () => {
        // A desktop click toggles the menu, so only click when it is closed.
        const open = mobile
          ? await openOriginal.isVisible()
          : (await trigger.getAttribute("aria-expanded")) === "true";
        if (!open) await activate(trigger);
        await expect(openOriginal).toBeVisible({
          timeout: mobile ? 1_000 : 3_000,
        });
      }).toPass({ timeout: 10_000 });
      const expected = [
        "Open original Wave",
        ...(author ? ["Edit post"] : []),
        "Remove from Curation",
      ];
      await expect
        .poll(async () =>
          (
            await actions
              .getByRole(mobile ? "button" : "menuitem")
              .allTextContents()
          )
            .map((text) => text.trim())
            .filter((text) => text && text !== "Close")
        )
        .toEqual(expected);
      await expect(actions.getByRole("separator")).toHaveCount(1);
      for (const name of expected) {
        const action = actions.getByRole(mobile ? "button" : "menuitem", {
          name,
          exact: true,
        });
        await expect(action).toHaveCSS("font-size", mobile ? "15px" : "16px");
        await expect(
          actions
            .getByRole(mobile ? "button" : "menuitem", { name, exact: true })
            .locator("svg")
        ).toHaveCount(mobile ? 1 : 0);
      }
      if (mobile) {
        await page.screenshot({
          path: testInfo.outputPath(
            `profile-curation-post-${author ? "author" : "visitor"}-sheet.png`
          ),
          animations: "disabled",
          scale: "css",
        });
        await activate(
          actions.getByRole("button", { name: "Close", exact: true })
        );
      } else await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    }
    await expectNoHorizontalOverflow(page);
    const addPost = page.getByRole("button", { name: "Add post", exact: true });
    await activate(addPost);
    const composer = page.getByRole("dialog", {
      name: mobile ? "Add post" : `Add post to ${curationName}`,
      exact: true,
    });
    await expect(
      composer.getByRole("heading", {
        name: mobile ? "Add post" : `Add post to ${curationName}`,
        exact: true,
      })
    ).toBeVisible();
    if (mobile) {
      await expect(
        composer.getByText(`to ${curationName}`, { exact: true })
      ).toBeVisible();
      await expect(
        composer.getByText(`to ${curationName}`, { exact: true })
      ).toHaveCSS("text-overflow", "ellipsis");
      await expect(
        composer.getByText(`to ${curationName}`, { exact: true })
      ).toHaveCSS("white-space", "nowrap");
      await expect(composer.getByRole("textbox")).toBeFocused();
      const header = await composer.evaluate((dialog) => {
        const title = dialog.querySelector("h2")!;
        const block = title.parentElement!.getBoundingClientRect();
        const close = dialog
          .querySelector('button[aria-label="Close"]')!
          .getBoundingClientRect();
        return { block: block.toJSON(), close: close.toJSON() };
      });
      expect(
        Math.abs(
          header.block.y +
            header.block.height / 2 -
            (header.close.y + header.close.height / 2)
        )
      ).toBeLessThan(1);
      expect(header.close.x).toBeGreaterThan(
        header.block.x + header.block.width
      );
      await page.screenshot({
        path: testInfo.outputPath("profile-curation-add-post-sheet.png"),
        animations: "disabled",
        scale: "css",
      });
      if (isCapacitorSimulationProject(testInfo.project.name)) {
        await expect
          .poll(() =>
            page.evaluate(() =>
              (
                globalThis as typeof globalThis & {
                  __playwrightKeyboardListeners?: string[];
                }
              ).__playwrightKeyboardListeners?.includes("keyboardDidShow")
            )
          )
          .toBe(true);
        for (const eventName of ["keyboardWillShow", "keyboardDidShow"]) {
          await page.evaluate(
            (eventName) =>
              globalThis.dispatchEvent(
                new CustomEvent(`playwright:${eventName}`, {
                  detail: { keyboardHeight: 300 },
                })
              ),
            eventName
          );
        }
        await expect
          .poll(async () =>
            Math.abs(
              (await page
                .getByRole("dialog", { name: "Add post", exact: true })
                .locator(".mobile-wrapper-dialog")
                .boundingBox())!.y +
                (await page
                  .getByRole("dialog", { name: "Add post", exact: true })
                  .locator(".mobile-wrapper-dialog")
                  .boundingBox())!.height -
                ((page.viewportSize()?.height ?? 0) - 300)
            )
          )
          .toBeLessThanOrEqual(2);
        for (const eventName of ["keyboardWillHide", "keyboardDidHide"]) {
          await page.evaluate(
            (eventName) =>
              globalThis.dispatchEvent(
                new CustomEvent(`playwright:${eventName}`, {
                  detail: { keyboardHeight: 0 },
                })
              ),
            eventName
          );
        }
      }
    }
    await activate(
      composer.getByRole("button", { name: "Close", exact: true })
    );
    await expect(addPost).toBeFocused();
    if (!mobile) {
      // A narrow desktop browser has no touch drag handle to supply top space.
      for (const width of [390, 768]) {
        await page.setViewportSize({ width, height: 844 });
        await activate(addPost);
        const compactComposer = page.getByRole("dialog", {
          name: "Add post",
          exact: true,
        });
        await expect(compactComposer.getByRole("textbox")).toBeFocused();
        const gaps = await compactComposer.evaluate((dialog) => {
          const top = dialog
            .querySelector(".mobile-wrapper-dialog")!
            .getBoundingClientRect().top;
          return {
            title:
              dialog.querySelector("h2")!.getBoundingClientRect().top - top,
            close:
              dialog
                .querySelector('button[aria-label="Close"]')!
                .getBoundingClientRect().top - top,
          };
        });
        expect(gaps.title).toBeGreaterThanOrEqual(16);
        expect(gaps.close).toBeGreaterThanOrEqual(16);
        await page.screenshot({
          path: testInfo.outputPath(
            `profile-curation-add-post-no-touch-${width}.png`
          ),
          animations: "disabled",
          scale: "css",
        });
        await compactComposer
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(addPost).toBeFocused();
      }
    }
  });

  test("profile More sits after Follow with standard app navigation", async ({
    page,
    isMobile,
  }, testInfo) => {
    await hideNextDevOverlay(page.context());
    await seedSession(page);
    await installHostedWalletReads(page);
    await finishHostedWalletInitialization(page, () =>
      page.goto("/following-artist-0")
    );
    const header = page
      .getByRole("main")
      .locator("[data-profile-shell]")
      .locator('section[aria-labelledby="profile-heading"]');
    const follow = header.getByRole("button", {
      name: /^Follow(?: back|ing)?$/,
    });
    const more = header.getByRole("button", {
      name: "Profile actions",
      exact: true,
    });
    await expect(more).toBeVisible();
    const [followBox, moreBox, dmBox] = await Promise.all([
      follow.boundingBox(),
      more.boundingBox(),
      header
        .getByRole("button", { name: "Send direct message", exact: true })
        .boundingBox(),
    ]);
    expect(dmBox!.x + dmBox!.width).toBeLessThanOrEqual(followBox!.x);
    expect(moreBox!.x).toBeGreaterThanOrEqual(followBox!.x + followBox!.width);
    expect(Math.abs(moreBox!.y - followBox!.y)).toBeLessThanOrEqual(1);
    if (!isMobile) {
      const [avatar, name, level] = await Promise.all([
        page.getByRole("main").locator("[data-profile-avatar]").boundingBox(),
        header.getByRole("heading", { level: 1 }).boundingBox(),
        page.getByRole("main").locator("[data-profile-level]").boundingBox(),
      ]);
      expect(moreBox!.x + moreBox!.width).toBeCloseTo(
        level!.x + level!.width,
        0
      );
      expect(name!.x).toBeCloseTo(avatar!.x, 0);
      expect(name!.y).toBeGreaterThanOrEqual(avatar!.y + avatar!.height);
      expect(followBox!.y + followBox!.height).toBeLessThanOrEqual(name!.y);
    }
    expect(
      await page.evaluate(
        () => document.querySelectorAll("[data-profile-top-bar]").length
      )
    ).toBe(0);
    if (isCapacitorSimulationProject(testInfo.project.name)) {
      await expect(
        page.getByRole("button", { name: "Search 6529", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Share page", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Open menu/ })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Back", exact: true })
      ).toHaveCount(0);
    }
    await page.screenshot({
      path: testInfo.outputPath("profile-inline-more.png"),
      animations: "disabled",
      scale: "css",
    });
    if (testInfo.project.use.hasTouch) await more.tap();
    else await more.click();
    await expect(
      page
        .getByRole("menuitem", { name: "Mute notifications", exact: true })
        .or(
          page
            .getByRole("dialog", { name: "Profile actions", exact: true })
            .getByRole("button", { name: "Mute notifications", exact: true })
        )
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await expectNoHorizontalOverflow(page);
  });

  for (const profile of ["playwright", "following-artist-0"]) {
    test(`native profile keeps standard header and inline actions with iPhone safe areas for ${profile}`, async ({
      page,
      baseURL,
      browserName,
    }, testInfo) => {
      test.skip(
        browserName !== "chromium",
        "Safe-area environment overrides require Chromium CDP."
      );
      await page.setViewportSize({ width: 430, height: 932 });
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        baseURL
      );
      await seedSession(page);
      await installHostedWalletReads(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Emulation.setSafeAreaInsetsOverride", {
        insets: { top: 59 },
      });
      await page.goto(`/${profile}`);
      expect(
        await page.evaluate(
          () => document.querySelectorAll("[data-profile-top-bar]").length
        )
      ).toBe(0);
      await expect(
        page.getByRole("button", { name: /^Open menu/ })
      ).toBeVisible();
      const search = page.getByRole("button", {
        name: "Search 6529",
        exact: true,
      });
      await expect(search).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Share page", exact: true })
      ).toBeVisible();
      const banner = page.getByRole("main").locator("[data-profile-banner]");
      const avatar = page.getByRole("main").locator("[data-profile-avatar]");
      for (const top of [59, 62, 0]) {
        await cdp.send("Emulation.setSafeAreaInsetsOverride", {
          insets: { top },
        });
        await expect
          .poll(async () => {
            const [buttonBox, bannerBox] = await Promise.all([
              search.boundingBox(),
              banner.boundingBox(),
            ]);
            return buttonBox && bannerBox
              ? bannerBox.y - buttonBox.y - buttonBox.height
              : -1;
          })
          .toBeGreaterThanOrEqual(0);
        const [buttonBox, bannerBox, avatarBox] = await Promise.all([
          search.boundingBox(),
          banner.boundingBox(),
          avatar.boundingBox(),
        ]);
        if (!buttonBox || !bannerBox || !avatarBox)
          throw new Error("Missing native profile header geometry");
        expect(buttonBox.y).toBeGreaterThanOrEqual(top);
        expect(avatarBox.y).toBeGreaterThan(bannerBox.y);
        if (profile === "playwright") {
          const edit = await page
            .getByRole("button", { name: "Edit profile", exact: true })
            .boundingBox();
          const preferences = await page
            .getByRole("link", { name: "Preferences", exact: true })
            .boundingBox();
          // The edit target includes 4px around the visible 36px icon.
          const bannerBottom = bannerBox.y + bannerBox.height;
          expect(avatarBox.y + avatarBox.height / 2).toBeCloseTo(
            bannerBottom,
            1
          );
          expect(edit!.height).toBe(44);
          expect(edit!.y + 4).toBeGreaterThanOrEqual(bannerBottom + 8);
          expect(edit!.y + edit!.height).toBeCloseTo(
            preferences!.y + preferences!.height,
            0
          );
          await expectProfileTouchTarget(
            page.getByRole("link", { name: "Preferences", exact: true })
          );
          expect(preferences!.x).toBeGreaterThan(edit!.x);
        } else {
          const follow = await page
            .getByRole("button", {
              name: /^Follow(?: back|ing)?$/,
              exact: true,
            })
            .boundingBox();
          const more = page.getByRole("button", {
            name: "Profile actions",
            exact: true,
          });
          const moreBox = await more.boundingBox();
          expect(moreBox!.x).toBeGreaterThanOrEqual(follow!.x + follow!.width);
          expect(Math.abs(moreBox!.y - follow!.y)).toBeLessThanOrEqual(1);
          if (top === 59) {
            await more.click();
            const sheet = page.getByRole("dialog", {
              name: "Profile actions",
              exact: true,
            });
            await expect(
              sheet.getByRole("button", {
                name: "Mute notifications",
                exact: true,
              })
            ).toBeVisible();
            await expect(
              sheet.getByRole("button", { name: "Block profile", exact: true })
            ).toBeVisible();
            await sheet
              .getByRole("button", { name: "Close", exact: true })
              .click();
            await expect(more).toBeFocused();
          }
        }
        if (top === 59)
          await page.screenshot({
            path: testInfo.outputPath("native-profile-safe-area.png"),
          });
        await expectNoHorizontalOverflow(page);
      }
      await cdp.detach();
    });
  }

  for (const profile of ["playwright", "following-artist-0"]) {
    test(`Brain wave rows scroll independently on ${profile === "playwright" ? "the owner's" : "a visitor's"} profile`, async ({
      page,
    }, testInfo) => {
      await seedSession(page);
      await installHostedWalletReads(page);
      await page.route("**/drops?**", (route) => route.fulfill({ json: [] }));
      const createdNames = [
        "Created wave with a long name",
        "Second created wave",
      ];
      const recentNames = Array.from(
        { length: 5 },
        (_, index) => `Recent wave ${index + 1} with a long name`
      );
      await page.route("**/v2/waves/profile-activity/**", (route) => {
        const isCreated =
          new URL(route.request().url()).searchParams.get("activity_type") ===
          "CREATED";
        return route.fulfill({
          json: {
            data: (isCreated ? createdNames : recentNames).map(
              (name, index) => ({
                wave_id: `00000000-0000-4000-8000-00000000000${index + 1}`,
                wave_name: name,
                wave_picture: null,
                is_private: false,
                total_drops_count: 12,
                latest_post_timestamp: 1713744000000,
              })
            ),
            next_cursor: null,
          },
        });
      });
      await page.goto(`/${profile}/brain`);
      const mobileStrip = page.getByTestId("brain-sidebar-mobile-strip");
      const desktop = page.getByTestId("brain-sidebar-desktop");
      if (testInfo.project.name === "web-desktop-chromium") {
        await expect(desktop).toBeVisible();
        await expect(mobileStrip).toBeHidden();
        await expect(desktop.getByRole("link")).toHaveText([
          ...createdNames.map((name) => new RegExp(name)),
          ...recentNames.map((name) => new RegExp(name)),
        ]);
        await page.screenshot({
          path: testInfo.outputPath(`brain-wave-rows-${profile}.png`),
          fullPage: true,
          animations: "disabled",
          scale: "css",
        });
        return;
      }

      const created = page.getByTestId("brain-created-waves-mobile");
      const recent = page.getByTestId("brain-recent-waves-mobile");
      await expect(created.getByRole("link")).toHaveText([createdNames[0]!]);
      await expect(recent.getByRole("link")).toHaveText(recentNames);
      await expect(desktop).toBeHidden();
      const widths = isCapacitorSimulationProject(testInfo.project.name)
        ? [390]
        : [320, 390, 768];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 });
        const shell = await page
          .getByRole("main")
          .locator("[data-profile-shell]")
          .filter({ has: mobileStrip })
          .boundingBox();
        const createdBox = await created.boundingBox();
        const recentBox = await recent.boundingBox();
        expect(recentBox!.y).toBeGreaterThan(
          createdBox!.y + createdBox!.height
        );
        for (const row of [created, recent]) {
          const rowBox = await row.boundingBox();
          const firstChip = await row.getByRole("link").first().boundingBox();
          expect(Math.abs(rowBox!.x - shell!.x)).toBeLessThanOrEqual(1);
          expect(
            Math.abs(rowBox!.x + rowBox!.width - shell!.x - shell!.width)
          ).toBeLessThanOrEqual(1);
          expect(firstChip!.x - rowBox!.x).toBe(16);
        }
        const heading = mobileStrip.getByText("Recently Active In", {
          exact: true,
        });
        const headingX = (await heading.boundingBox())!.x;
        await recent.getByRole("link").first().focus();
        await recent.getByRole("link").last().focus();
        expect(
          await recent.evaluate((node) => node.scrollLeft)
        ).toBeGreaterThan(0);
        expect(await created.evaluate((node) => node.scrollLeft)).toBe(0);
        expect((await heading.boundingBox())!.x).toBe(headingX);
        await expect(recent.getByRole("link").last()).toBeInViewport();
        await recent.evaluate((node) => {
          node.scrollLeft = 0;
        });
        await expectNoHorizontalOverflow(page);
      }
      await page.screenshot({
        path: testInfo.outputPath(`brain-wave-rows-${profile}.png`),
        fullPage: true,
        animations: "disabled",
        scale: "css",
      });
    });
  }

  for (const profile of ["playwright", "following-artist-0"]) {
    test(`Curation profile layout preserves ${profile === "playwright" ? "owner" : "visitor"} controls and empty copy`, async ({
      page,
      baseURL,
    }, testInfo) => {
      await hideNextDevOverlay(page.context());
      await seedSession(page);
      await installHostedWalletReads(page);
      const api = getSandboxApiOrigin(baseURL);
      const waveId = "00000000-0000-4000-8000-000000000529";
      const waveResponse = await page.request.get(`${api}/api/waves/${waveId}`);
      const wave = (await waveResponse.json()) as ApiWave;
      wave.name = "A source Wave with a long name";
      wave.picture = "/6529.svg";
      wave.metrics.drops_count = 12345;
      wave.metrics.subscribers_count = 6789;
      const title = "A long collection title that wraps beside owner actions";
      let curationName = title;
      let connected = true;
      await page.route("**/api/profiles/*/wave", (route) =>
        route.fulfill({
          json: {
            profile_wave_id: connected ? waveId : null,
            profile_curation_id: connected ? "profile-curation" : null,
          },
        })
      );
      await page.route(`${api}/api/waves/${waveId}`, (route) =>
        route.fulfill({ json: wave })
      );
      await page.route(`${api}/api/waves/${waveId}/curations`, (route) =>
        route.fulfill({
          json: [
            {
              id: "profile-curation",
              name: curationName,
              wave_id: waveId,
              group_id: null,
              created_at: 1,
              updated_at: 1,
              priority_order: 1,
            },
          ],
        })
      );
      await page.route(`**/v2/waves/${waveId}/curations/*/drops?**`, (route) =>
        route.fulfill({ json: { data: [], page: 1, next: false } })
      );
      await page.route(`${api}/api/waves?**`, (route) =>
        route.fulfill({ json: [] })
      );
      await finishHostedWalletInitialization(page, () =>
        page.goto(`/${profile}/curations`)
      );
      const heading = page.getByRole("heading", { name: title, exact: true });
      await expect(heading).toBeVisible();
      const mobile = testInfo.project.name !== "web-desktop-chromium";
      const owner = profile === "playwright";
      const source = page.getByRole("button", {
        name: `Open source Wave ${wave.name}`,
        exact: true,
      });
      const manage = page.getByRole("button", {
        name: mobile ? "Manage" : "Curation options",
        exact: true,
      });
      const add = page.getByRole("button", { name: "Add post", exact: true });
      await expect(source).toBeVisible();
      await expect(manage).toHaveCount(owner ? 1 : 0);
      await expect(add).toHaveCount(owner ? 1 : 0);
      const firstPost = page.getByRole("button", {
        name: "Add your first post",
        exact: true,
      });
      await expect(firstPost).toHaveCount(owner ? 1 : 0);
      if (owner)
        await expect(firstPost).toHaveCSS("height", mobile ? "44px" : "40px");
      if (mobile) {
        await expect(
          page.getByText("12,345 source posts • 6,789 joined", { exact: true })
        ).toBeVisible();
        await expect(
          page.getByText("Source Wave:", { exact: true })
        ).toBeVisible();
        const stats = page.getByText("12,345 source posts • 6,789 joined", {
          exact: true,
        });
        expect(await stats.textContent()).toContain("\u00a0•\u00a0");
        await expect(source.getByText(wave.name, { exact: true })).toHaveCSS(
          "white-space",
          "nowrap"
        );
        await expect(source.getByText(wave.name, { exact: true })).toHaveCSS(
          "text-overflow",
          "ellipsis"
        );
        const widths = isCapacitorSimulationProject(testInfo.project.name)
          ? [390]
          : [320, 390, 768];
        const headingText = page
          .getByRole("heading", { name: title, exact: true })
          .locator("span");
        const sections = page.getByRole("navigation", {
          name: "Identity sections",
        });
        const ownerControls = owner ? [manage, add, stats] : [];
        for (const width of widths) {
          await page.setViewportSize({ width, height: 1000 });
          await expect(heading).toHaveCSS("font-size", "18px");
          if (owner) {
            await expect(manage).toHaveCSS("width", "36px");
            await expect(manage).toHaveCSS("height", "36px");
            await expect(manage).toHaveText("");
            await expect(add).toHaveCSS("height", "36px");
            await expect(add).toHaveCSS("font-size", "13px");
          }
          const [
            headingBox,
            headingTextBox,
            sourceBox,
            sectionsBox,
            manageBox,
            addBox,
            statsBox,
          ] = await readCurationLayoutBoxes(
            page,
            heading,
            headingText,
            source,
            sections,
            ...ownerControls
          );
          expect(sourceBox!.y).toBeGreaterThan(
            headingBox!.y + headingBox!.height
          );
          if (owner) {
            expect(Math.abs(headingBox!.y - manageBox!.y)).toBeLessThanOrEqual(
              1
            );
            expect(
              headingTextBox!.x + headingTextBox!.width
            ).toBeLessThanOrEqual(manageBox!.x);
            expect(
              Math.abs(
                manageBox!.x +
                  manageBox!.width -
                  sectionsBox!.x -
                  sectionsBox!.width
              )
            ).toBeLessThanOrEqual(1);
            expect(statsBox!.y).toBeGreaterThanOrEqual(
              sourceBox!.y + sourceBox!.height
            );
            expect(statsBox!.x + statsBox!.width).toBeLessThanOrEqual(
              addBox!.x
            );
            expect(
              Math.abs(
                statsBox!.y +
                  statsBox!.height / 2 -
                  addBox!.y -
                  addBox!.height / 2
              )
            ).toBeLessThanOrEqual(1);
            expect(
              Math.abs(
                addBox!.x + addBox!.width - sectionsBox!.x - sectionsBox!.width
              )
            ).toBeLessThanOrEqual(1);
          } else {
            expect(headingTextBox!.width).toBeCloseTo(sectionsBox!.width, 0);
          }
          await expectNoHorizontalOverflow(page);
        }
        if (owner) {
          await manage.click();
          const sheet = page.getByRole("dialog", {
            name: "Manage",
            exact: true,
          });
          await expect(
            sheet.getByRole("heading", { name: "Manage", exact: true })
          ).toBeVisible();
          await page.screenshot({
            path: testInfo.outputPath(`curation-manage-${profile}.png`),
            animations: "disabled",
            scale: "css",
          });
          await sheet
            .getByRole("button", { name: "Close", exact: true })
            .click();
          await expect(manage).toBeFocused();
        }
      } else {
        await expect(
          page.getByText("12345 source posts • 6789 joined", { exact: true })
        ).toBeVisible();
        if (owner) await expect(manage).toContainText("Manage");
      }
      await page.screenshot({
        path: testInfo.outputPath(`curation-${profile}.png`),
        fullPage: true,
        animations: "disabled",
        scale: "css",
      });
      await page
        .getByRole("heading", { name: title, exact: true })
        .locator("..")
        .screenshot({
          path: testInfo.outputPath(`curation-header-${profile}.png`),
          animations: "disabled",
          scale: "css",
        });
      if (owner && mobile) {
        curationName = "Art";
        await finishHostedWalletInitialization(page, () => page.reload());
        const shortHeading = page.getByRole("heading", {
          name: "Art",
          exact: true,
        });
        await expect(shortHeading).toBeVisible();
        for (const width of [320, 390, 768]) {
          await page.setViewportSize({ width, height: 1000 });
          const [headingBox, headingTextBox, manageBox] =
            await readCurationLayoutBoxes(
              page,
              shortHeading,
              page
                .getByRole("heading", { name: "Art", exact: true })
                .locator("span"),
              manage
            );
          expect(Math.abs(headingBox!.y - manageBox!.y)).toBeLessThanOrEqual(1);
          expect(headingTextBox!.x + headingTextBox!.width).toBeLessThanOrEqual(
            manageBox!.x
          );
          await expectNoHorizontalOverflow(page);
        }
        await page.setViewportSize({ width: 390, height: 1000 });
        await page
          .getByRole("heading", { name: "Art", exact: true })
          .locator("..")
          .screenshot({
            path: testInfo.outputPath(`curation-short-header-${profile}.png`),
            animations: "disabled",
            scale: "css",
          });
      }
      let curationGradient: string | undefined;
      if (!owner) {
        await page.route(`${api}/api/waves/${waveId}/curations`, (route) =>
          route.fulfill({ json: [] })
        );
        await finishHostedWalletInitialization(page, () => page.reload());
        const noCurations = page
          .getByRole("heading", { name: "No Curations yet", exact: true })
          .locator("xpath=ancestor::section");
        const gradient = page
          .getByRole("heading", { name: "No Curations yet", exact: true })
          .locator("xpath=ancestor::section")
          .locator(':scope > [aria-hidden="true"]')
          .first();
        await expect(gradient).toBeVisible();
        curationGradient = await gradient.evaluate(
          (element) => getComputedStyle(element).backgroundImage
        );
        expect(curationGradient).toContain("radial-gradient");
        await noCurations.screenshot({
          path: testInfo.outputPath("curation-no-curations.png"),
          animations: "disabled",
          scale: "css",
        });
      }
      connected = false;
      await finishHostedWalletInitialization(page, () => page.reload());
      const emptyTitle = owner ? "Create a Curation" : "No featured wave yet";
      const emptyHeading = page.getByRole("heading", {
        name: emptyTitle,
        exact: true,
      });
      await expect(emptyHeading).toBeVisible();
      const emptyGradient = page
        .getByRole("heading", { name: emptyTitle, exact: true })
        .locator("xpath=ancestor::section")
        .locator(':scope > [aria-hidden="true"]')
        .first();
      await expect(emptyGradient).toBeVisible();
      await expect(emptyGradient).toHaveCSS(
        "background-image",
        /radial-gradient/
      );
      if (curationGradient)
        await expect(emptyGradient).toHaveCSS(
          "background-image",
          curationGradient
        );
      await expect(
        page.getByText(
          owner
            ? "Create a collection of posts to feature on your profile."
            : "This profile hasn't selected a featured wave for Curation yet.",
          { exact: true }
        )
      ).toBeVisible();
      if (mobile) {
        await expect(emptyHeading).toHaveCSS("font-size", "17px");
        await expect(emptyHeading).toHaveCSS("font-weight", "600");
        await expect(
          page
            .getByRole("heading", { name: emptyTitle, exact: true })
            .locator("..")
            .getByRole("paragraph")
        ).toHaveCSS("font-size", "14px");
        const panel = page
          .getByRole("heading", { name: emptyTitle, exact: true })
          .locator("xpath=ancestor::section");
        await expect(panel).toHaveCSS("border-radius", "12px");
        if (owner) {
          const create = page.getByRole("button", {
            name: "Create Curation",
            exact: true,
          });
          const advanced = page.getByRole("link", {
            name: "Advanced Wave setup",
            exact: true,
          });
          await expect(create).toHaveCount(1);
          await expect(create).toHaveCSS("height", "44px");
          await expect(advanced).toHaveCSS(
            "background-color",
            "rgba(0, 0, 0, 0)"
          );
          const createBox = await create.boundingBox();
          const advancedBox = await advanced.boundingBox();
          expect(advancedBox!.y).toBeGreaterThanOrEqual(
            createBox!.y + createBox!.height
          );
        }
      }
      await page.screenshot({
        path: testInfo.outputPath(`curation-empty-${profile}.png`),
        fullPage: true,
        animations: "disabled",
        scale: "css",
      });
    });
  }

  test("Guided welcome arrives once, respects motion preferences and preserves focus", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    await seedGettingStartedSession(page, true);
    await observeGettingStartedScroll(page);
    await page.emulateMedia({
      reducedMotion: isMobile ? "reduce" : "no-preference",
    });
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await installHostedWalletReads(page);
    await finishHostedWalletInitialization(page, () =>
      page.goto("/playwright")
    );
    const guidance = page.getByRole("region", {
      name: "Getting started with your identity",
      exact: true,
    });
    await expect(guidance).toBeVisible();
    const expectedScrolls = [
      {
        behavior: isMobile ? "instant" : "smooth",
        block: "start",
        focused: false,
        rendered: true,
      },
    ];
    await expect
      .poll(() => getGettingStartedScrolls(page))
      .toEqual(expectedScrolls);
    // Keep the native scroll call real: the card must actually reach the viewport.
    await expect
      .poll(async () => {
        const box = await guidance.boundingBox();
        return box !== null && box.y >= 0 && box.y < 200;
      })
      .toBe(true);
    expect(
      await guidance.evaluate((element) =>
        element.contains(document.activeElement)
      )
    ).toBe(false);
    expect(
      await page.evaluate(() =>
        sessionStorage.getItem("identity-getting-started-arrival:playwright")
      )
    ).toBeNull();
    await finishHostedWalletInitialization(page, () => page.reload());
    await expect(guidance).toBeVisible();
    expect(await getGettingStartedScrolls(page)).toEqual(expectedScrolls);
    await guidance
      .getByRole("link", { name: "Find a Wave", exact: true })
      .click();
    await page.waitForURL(/\/discover$/, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await page.goBack();
    await expect(guidance).toBeVisible();
    expect(await getGettingStartedScrolls(page)).toEqual(expectedScrolls);
  });

  test("Guided welcome explains paths, opens eligibility and keeps dismissal across reload", async ({
    page,
    baseURL,
    isMobile,
  }, testInfo) => {
    await seedGettingStartedSession(page);
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await openOwnProfile(page);
    if (isMobile) await page.setViewportSize({ width: 320, height: 900 });
    const guidance = page.getByRole("region", {
      name: "Getting started with your identity",
      exact: true,
    });
    await expect(
      guidance.getByRole("heading", { name: "Your profile is ready" })
    ).toBeVisible();
    await expect(
      guidance.getByText("Profile created", { exact: true })
    ).toHaveCount(0);
    const allGuidance = page.getByRole("region", {
      name: "Getting started with your identity",
      exact: true,
      includeHidden: true,
    });
    const dismissGuide = guidance.getByRole("button", {
      name: "Dismiss guide",
      exact: true,
    });
    const minimumDismissHeight = await page.evaluate(() =>
      globalThis.matchMedia("(pointer: coarse)").matches ? 44 : 32
    );
    await expect(
      guidance.getByText("Getting started", { exact: true })
    ).toBeVisible();
    await expect(dismissGuide).toHaveText("Dismiss");
    await expect(dismissGuide).toHaveAttribute("title", "Dismiss guide");
    for (const width of [768, 1023, 1024, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(allGuidance).toHaveCount(1);
      await expect(guidance).toBeVisible();
      await expectNoHorizontalOverflow(page);
      const headingBounds = await guidance
        .getByRole("heading", { name: "Your profile is ready", exact: true })
        .evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const box = range.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        });
      const dismissBounds = await dismissGuide.boundingBox();
      expect(dismissBounds).not.toBeNull();
      const separated =
        headingBounds.x + headingBounds.width <= dismissBounds!.x ||
        headingBounds.y >= dismissBounds!.y + dismissBounds!.height;
      expect(separated, `Guide header controls overlap at ${width}px`).toBe(
        true
      );
      expect(dismissBounds!.height).toBeGreaterThanOrEqual(
        minimumDismissHeight
      );
      expect(dismissBounds!.width).toBeGreaterThanOrEqual(44);
      if (width === 390 || width === 320) {
        const discoverBounds = await guidance
          .getByRole("link", { name: "Find a Wave", exact: true })
          .boundingBox();
        const learnBounds = await guidance
          .getByRole("link", { name: "How 6529 works", exact: true })
          .boundingBox();
        expect(discoverBounds).not.toBeNull();
        expect(learnBounds).not.toBeNull();
        expect(discoverBounds!.height).toBeGreaterThanOrEqual(44);
        expect(
          Math.abs(discoverBounds!.height - learnBounds!.height)
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(discoverBounds!.width - learnBounds!.width)
        ).toBeLessThanOrEqual(1);
        // Desktop retains its rail at this viewport; the two-up layout is a phone requirement.
        if (width === 390 && isMobile) {
          expect(
            Math.abs(
              discoverBounds!.y +
                discoverBounds!.height / 2 -
                (learnBounds!.y + learnBounds!.height / 2)
            )
          ).toBeLessThanOrEqual(1);
        } else if (width === 320) {
          expect(learnBounds!.y).toBeGreaterThanOrEqual(
            discoverBounds!.y + discoverBounds!.height
          );
        }
      }
    }
    await page.setViewportSize({
      width: isMobile ? 320 : 1280,
      height: 900,
    });
    await expect(
      guidance.getByText(
        "Welcome to 6529. Start with a Wave, a space for conversation, art, and community decisions.",
        { exact: true }
      )
    ).toBeVisible();
    await expect(
      guidance.getByText("Check nomination requirements for The Memes.", {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      guidance.getByRole("link", { name: /^The Memes Main Stage/ })
    ).toHaveAttribute("href", /^\/waves\//);
    await expect(
      guidance.getByRole("link", { name: "How 6529 works", exact: true })
    ).toHaveAttribute("href", "/join-6529");
    await expect(
      guidance.getByRole("link", { name: "Create a wave", exact: true })
    ).toHaveCount(0);
    const submissionGuidance = guidance.getByRole("button", {
      name: /^Before you submit art/,
    });
    if (isMobile) await submissionGuidance.tap();
    else await submissionGuidance.click();
    const eligibility = page.getByRole("dialog", {
      name: isMobile
        ? "Before you submit art"
        : "Main Stage submission eligibility",
      exact: true,
    });
    await expect(
      eligibility.getByText("Unlock submissions", { exact: true })
    ).toBeVisible();
    if (!isMobile) await expect(eligibility).toHaveCSS("opacity", "1");
    await expect(eligibility).toContainText("MemesNominee REP");
    await expect(eligibility).toContainText("50,000");
    await expect(
      eligibility.getByRole("link", { name: "Get nominated", exact: true })
    ).toHaveAttribute("href", "/waves/0ecb95d0-d8f2-48e8-8137-bfa71ee8593c");
    await expectNoHorizontalOverflow(page);
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    const eligibilityScreenshot = testInfo.outputPath("guided-eligibility.png");
    await page.screenshot({
      path: eligibilityScreenshot,
      style: "nextjs-portal{display:none!important}",
    });
    await testInfo.attach("guided-eligibility", {
      path: eligibilityScreenshot,
      contentType: "image/png",
    });
    if (isMobile) {
      await eligibility
        .getByRole("button", { name: "Close", exact: true })
        .tap();
    } else {
      await expect(eligibility).toHaveAttribute("aria-modal", "false");
      await submissionGuidance.press("Escape");
    }
    await expect(eligibility).toHaveCount(0);
    await expect(submissionGuidance).toBeFocused();
    await expectNoHorizontalOverflow(page);
    await expectAxeClean(page, {
      include: ['[aria-label="Getting started with your identity"]'],
    });
    const screenshotPath = testInfo.outputPath("guided-welcome.png");
    // Capture the resting appearance after proving keyboard focus restoration.
    await guidance
      .getByRole("heading", { name: "Your profile is ready" })
      .click();
    await guidance.screenshot({
      path: screenshotPath,
      style: "nextjs-portal{display:none!important}",
    });
    await testInfo.attach("guided-welcome", {
      path: screenshotPath,
      contentType: "image/png",
    });
    const findWave = guidance.getByRole("link", {
      name: "Find a Wave",
      exact: true,
    });
    await expect(findWave).toHaveAttribute("href", "/discover");
    if (isMobile) await findWave.tap();
    else {
      await findWave.focus();
      await expect(findWave).toBeFocused();
      await findWave.press("Enter");
    }
    await page.waitForURL(/\/discover$/, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await page.goBack();
    await expect(guidance).toHaveCount(1);
    await expect(guidance).toBeVisible();
    await dismissGuide.click();
    await expect(guidance).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("navigation", { name: "Identity sections" })
    ).toBeVisible();
    await expect(guidance).toHaveCount(0);
  });

  test("Guided welcome eligibility follows input capabilities and supports keyboard dismissal", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    await seedGettingStartedSession(page);
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await openOwnProfile(page);
    // A wide touch device still uses the sheet/dialog; a narrow mouse window
    // still uses the desktop popover.
    await page.setViewportSize({ width: isMobile ? 1280 : 600, height: 900 });
    const trigger = page
      .getByRole("region", {
        name: "Getting started with your identity",
        exact: true,
      })
      .getByRole("button", { name: /^Before you submit art/ });
    const eligibility = page.getByRole("dialog", {
      name: isMobile
        ? "Before you submit art"
        : "Main Stage submission eligibility",
      exact: true,
    });
    await trigger.scrollIntoViewIfNeeded();
    if (!isMobile) {
      await trigger.hover();
      await expect(eligibility).toBeVisible();
      await eligibility.hover();
      await expect(eligibility).toBeVisible();
      // The hover card can cover the heading on a narrow mouse viewport.
      // Click the visible guide label to retain the outside-click contract.
      await page
        .getByRole("region", {
          name: "Getting started with your identity",
          exact: true,
        })
        .getByText("Getting started", { exact: true })
        .click();
      await expect(eligibility).toHaveCount(0);
    }
    for (const key of ["Enter", "Space"]) {
      await trigger.focus();
      await trigger.press(key);
      await expect(
        eligibility.getByText("Unlock submissions", { exact: true })
      ).toBeVisible();
      if (isMobile) {
        await expect(eligibility).toHaveAttribute("aria-modal", "true");
        await eligibility
          .getByRole("button", { name: "Close", exact: true })
          .click();
      } else {
        await expect(eligibility).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(
          eligibility.getByRole("link", { name: "Get nominated", exact: true })
        ).toBeFocused();
        await page.keyboard.press("Escape");
      }
      await expect(eligibility).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
    await expectNoHorizontalOverflow(page);
  });

  test("Guided welcome keeps About editing in the profile editor", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    await seedGettingStartedSession(page);
    await observeGettingStartedScroll(page);
    const api = getSandboxApiOrigin(baseURL);
    await installStatements(page, api);
    await openOwnProfile(page);
    const guidance = page.getByRole("region", {
      name: "Getting started with your identity",
      exact: true,
    });
    const editProfile = page.getByRole("button", {
      name: "Edit profile",
      exact: true,
    });
    await expect(
      guidance.getByRole("button", { name: /About statement/ })
    ).toHaveCount(0);
    await openAboutEditor(page);
    const input = page.getByRole("textbox", {
      name: "About statement",
      exact: true,
    });
    await expect(input).toBeVisible();
    await input.fill("This introduction is cancelled.");
    await page.keyboard.press("Escape");
    if (!isMobile) {
      await page
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
    }
    await expect(input).toHaveCount(0);
    await expect(editProfile).toBeFocused();
    await openAboutEditor(page);
    await expect(input).toBeEmpty();
    const draft = "A new member exploring art and community decisions.";
    await input.fill(draft);
    let failNextSave = true;
    await page.route(`${api}/api/profiles/*/cic/statements`, (route) => {
      if (route.request().method() === "POST" && failNextSave) {
        failNextSave = false;
        return route.fulfill({ status: 400, json: { error: "Unavailable" } });
      }
      return route.fallback();
    });
    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await expect(
      page.getByRole("heading", { name: "Couldn't save About", exact: true })
    ).toBeVisible();
    await expect(input).toHaveValue(draft);
    await expect(save).toBeEnabled();
    await save.click();
    await expect(input).toHaveCount(0);
    await expect(
      guidance.getByRole("button", { name: /About statement/ })
    ).toHaveCount(0);
    await expect(editProfile).toBeFocused();
    await expect(page.getByText(draft, { exact: true })).toBeVisible();
    await openAboutEditor(page);
    await expect(input).toHaveValue(draft);
    await page.keyboard.press("Escape");
    await expect(input).toHaveCount(0);
    expect(await getGettingStartedScrolls(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  test("hydrates a saved owner session on a direct profile load and reload", async ({
    page,
    baseURL,
    isMobile,
  }, testInfo) => {
    const hydrationWarnings: string[] = [];
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /hydration|hydrated|server rendered|did not match|didn't match/i.test(
          message.text()
        )
      ) {
        hydrationWarnings.push(message.text());
      }
    });
    await seedSession(page);
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await installHostedWalletReads(page);
    await finishHostedWalletInitialization(page, () =>
      page.goto("/playwright")
    );
    const edit = page.getByRole("button", {
      name: "Edit profile",
      exact: true,
    });
    const tabs = page.getByRole("navigation", { name: "Identity sections" });
    for (const load of ["direct", "reload"]) {
      if (load === "reload") {
        await finishHostedWalletInitialization(page, () => page.reload());
      }
      await expect(edit).toBeVisible({
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expect(edit).toHaveCount(1);
      await expect(
        page.getByRole("link", { name: "Preferences", exact: true })
      ).toBeVisible();
      if ((page.viewportSize()?.width ?? 0) < 1024) {
        const preferences = page.getByRole("link", {
          name: "Preferences",
          exact: true,
        });
        const heading = page.getByRole("heading", {
          name: "playwright",
          exact: true,
        });
        const [editBox, preferencesBox, headingBox] = await Promise.all([
          edit.boundingBox(),
          preferences.boundingBox(),
          heading.boundingBox(),
        ]);
        if (!editBox || !preferencesBox || !headingBox) {
          throw new Error("Owner header controls must have visible bounds");
        }
        expect(editBox.y + editBox.height).toBeLessThan(headingBox.y);
        await expect(preferences).toHaveText("");
        const editCenter = editBox.y + editBox.height / 2;
        const preferencesCenter = preferencesBox.y + preferencesBox.height / 2;
        expect(Math.abs(editCenter - preferencesCenter)).toBeLessThanOrEqual(4);
        expect(preferencesBox.x).toBeGreaterThan(editBox.x);
        expect(preferencesBox.height).toBe(36);
        expect(preferencesBox.width).toBe(36);
        await expectProfileTouchTarget(preferences);
        expect(preferencesBox.y + preferencesBox.height).toBeLessThanOrEqual(
          headingBox.y
        );
        expect(preferencesBox.x + preferencesBox.width).toBeGreaterThan(
          (page.viewportSize()?.width ?? 0) - 64
        );
      }
      await expect(
        tabs.getByRole("link", { name: "Brain", exact: true })
      ).toBeVisible();
      await expect(
        tabs.getByRole("link", { name: "Proxy", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: /^Open your following list:/ })
      ).toBeVisible();
      const statementsTab = page.getByRole("button", {
        name: /^ID Statements/,
      });
      if (await statementsTab.isVisible()) await statementsTab.click();
      await expect(
        page.getByRole("button", { name: "Add", exact: true })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(hydrationWarnings, `${load} hydration console warnings`).toEqual(
        []
      );
    }
    await testInfo.attach("cold-owner-profile", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    if (isMobile) await edit.click();
    else await edit.press("Enter");
    const about = await aboutMenuButton(page);
    if (await about.isVisible()) await about.click();
    await expect(
      page.getByRole("textbox", { name: "About statement", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Close", exact: true }).click();
  });

  test("adds, edits and removes About through the profile editor", async ({
    page,
    baseURL,
    isMobile,
  }, testInfo) => {
    await seedSession(page);
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await openOwnProfile(page);
    const edit = page.getByRole("button", {
      name: "Edit profile",
      exact: true,
    });
    await expect(
      page.getByRole("button", { name: /^(Add|Edit) About statement$/ })
    ).toHaveCount(0);
    if (isMobile)
      expect((await edit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    else {
      await edit.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(edit).toBeFocused();
    }
    await page.screenshot({ path: testInfo.outputPath("empty-profile.png") });
    await openAboutEditor(page);
    const input = page.getByRole("textbox", {
      name: "About statement",
      exact: true,
    });
    const save = page.getByRole("button", { name: "Save", exact: true });
    if (!isMobile) {
      await expect(
        page.getByRole("textbox", { name: "Profile name", exact: true })
      ).toBeVisible();
      for (const name of ["Profile cover", "Profile picture"])
        await expect(
          page.getByRole("heading", { name, exact: true })
        ).toBeVisible();
    }
    await expect(save).toBeDisabled();
    await input.fill(LONG_ABOUT);
    await save.click();
    await expect(input).toHaveCount(0);
    await expect(page.getByText(LONG_ABOUT, { exact: true })).toBeVisible();
    if (isMobile) {
      const [bio, stats, level] = await Promise.all([
        page.getByRole("main").locator("#profile-about").boundingBox(),
        page.getByRole("main").locator("[data-profile-stats]").boundingBox(),
        page.getByRole("main").locator("[data-profile-level]").boundingBox(),
      ]);
      expect(stats!.y).toBeGreaterThanOrEqual(bio!.y + bio!.height);
      expect(level!.y).toBeGreaterThanOrEqual(stats!.y + stats!.height);
      await page.getByRole("button", { name: "See more", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "See less", exact: true })
      ).toBeVisible();
      await page.getByRole("button", { name: "See less", exact: true }).click();
      await expect(input).toHaveCount(0);
    } else {
      const level = page.getByRole("main").locator("[data-profile-level]");
      const [name, bio, links, stats, heading, chart] = await Promise.all([
        page.getByRole("main").locator("#profile-heading").boundingBox(),
        page.getByRole("main").locator("#profile-about").boundingBox(),
        page.getByRole("main").locator("[data-network-links]").boundingBox(),
        page.getByRole("main").locator("[data-profile-stats]").boundingBox(),
        level.getByText(/^Level \d+$/).boundingBox(),
        level.boundingBox(),
      ]);
      // The 27px level inset and 21px name inset align the two font sizes.
      expect(heading!.y - name!.y).toBeCloseTo(6, 0);
      expect(bio!.x).toBeCloseTo(name!.x, 0);
      expect(bio!.y).toBeGreaterThanOrEqual(name!.y + name!.height);
      expect(links!.y).toBeGreaterThanOrEqual(bio!.y + bio!.height);
      expect(chart!.x).toBeGreaterThanOrEqual(bio!.x + bio!.width);
      expect(stats!.x).toBeCloseTo(bio!.x, 0);
      expect(stats!.y).toBeGreaterThanOrEqual(links!.y + links!.height);
      expect(stats!.y - links!.y - links!.height).toBeCloseTo(34, 0);
      expect(stats!.width).toBeCloseTo(bio!.width, 0);
      expect(chart!.width).toBe(500);
      expect(chart!.x - stats!.x - stats!.width).toBeCloseTo(64, 0);
    }
    await openAboutEditor(page);
    await expect(input).toHaveValue(LONG_ABOUT);
    await input.fill("Updated About statement for this isolated test.");
    await save.click();
    await expect(input).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectAxeClean(page, { include: ["#profile-about"] });
    await openAboutEditor(page);
    await expect(input).toHaveValue(
      "Updated About statement for this isolated test."
    );
    await input.fill("");
    await expect(input).toBeEmpty();
    await expect(save).toBeEnabled();
    await save.click();
    await expect(input).toHaveCount(0);
    await expect(
      page.getByText("Updated About statement for this isolated test.", {
        exact: true,
      })
    ).toHaveCount(0);
    await openAboutEditor(page);
    await expect(input).toBeEmpty();
    await expect(save).toBeDisabled();
  });

  test("retains the draft on save errors and moderation warnings", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    await seedSession(page);
    await installStatements(page, getSandboxApiOrigin(baseURL));
    await openOwnProfile(page);
    await openAboutEditor(page);
    const input = page.getByRole("textbox", {
      name: "About statement",
      exact: true,
    });
    const save = page.getByRole("button", { name: "Save", exact: true });
    const failures = [
      ["Unavailable", "Couldn't save About"],
      ["About statement rejected for hate speech", "Hate speech warning"],
      [
        "About statement rejected for personal insults",
        "Personal insult warning",
      ],
      ["About statement denied for inappropriate language", "Language warning"],
      [
        "About statement rejected for doxxing of another person",
        "Privacy warning",
      ],
    ] as const;
    for (const [error, title] of failures) {
      await page.route(
        `${getSandboxApiOrigin(baseURL)}/api/profiles/*/cic/statements`,
        (route) =>
          route.request().method() === "POST"
            ? route.fulfill({ status: 400, json: { error } })
            : route.fallback()
      );
      await input.fill(`Safe draft for the ${title} fixture.`);
      const draft = await input.inputValue();
      await save.click();
      await expect(
        page.getByRole("heading", { name: title, exact: true })
      ).toBeVisible();
      await expect(input).toHaveValue(draft);
      await expect(input).toHaveAttribute(
        "aria-invalid",
        error === "Unavailable" ? "false" : "true"
      );
      await expect(input).toHaveAttribute(
        "aria-describedby",
        /profile-about-error/
      );
      await expect(save).toBeEnabled();
    }
    await page.keyboard.press("Escape");
    if (!isMobile) {
      await expect(
        page.getByRole("heading", { name: "Discard your changes?" })
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Keep editing", exact: true })
        .click();
      await expect(input).toBeVisible();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
    }
    await expect(input).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Edit profile", exact: true })
    ).toBeFocused();
  });

  for (const [locale, editLabel, aboutLabel, statementLabel] of [
    ["ar", "تعديل الملف الشخصي", "نبذة", "النبذة"],
    ["he-IL", "עריכת פרופיל", "אודות", "הצהרת אודות"],
    ["fa-IR", "ویرایش پروفایل", "درباره", "بیانیه «درباره»"],
    ["ur-PK", "پروفائل میں ترمیم کریں", "تعارف", "تعارفی بیان"],
  ] as const) {
    test.describe(`Profile editing in ${locale}`, () => {
      test.use({ locale, reducedMotion: "reduce" });

      test("keeps the owner menu aligned and usable with a keyboard in a narrow RTL window", async ({
        page,
        baseURL,
        isMobile,
      }) => {
        test.skip(isMobile, "The narrow desktop window uses the field menu.");
        await seedSession(page);
        await installStatements(page, getSandboxApiOrigin(baseURL));
        await installHostedWalletReads(page);
        await finishHostedWalletInitialization(page, () =>
          page.goto("/playwright")
        );
        const edit = page.getByRole("button", { name: editLabel, exact: true });
        await expect(edit).toBeVisible({
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        });
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        await page.setViewportSize({ width: 600, height: 850 });
        await edit.press("Enter");
        const about = page.getByRole("button", {
          name: aboutLabel,
          exact: true,
        });
        await expect(about).toBeVisible();
        await expect(about).toHaveCSS("text-align", /^(start|right)$/);
        const arrow = await about.evaluate((row) => {
          const icon = row.lastElementChild;
          if (!(icon instanceof SVGSVGElement))
            throw new Error("Missing chevron");
          const style = getComputedStyle(icon);
          return {
            mirrored:
              style.transform !== "none" &&
              new DOMMatrixReadOnly(style.transform).m11 < 0,
            inset: Number.parseFloat(style.marginInlineEnd),
          };
        });
        expect(arrow.mirrored).toBe(true);
        expect(arrow.inset).toBeGreaterThan(0);
        await about.press("Enter");
        await expect(
          page.getByRole("textbox", { name: statementLabel, exact: true })
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await page.keyboard.press("Escape");
        await expect(edit).toBeFocused();
      });
    });
  }

  test("uses the existing field menu in narrow desktop windows", async ({
    page,
    isMobile,
  }) => {
    test.skip(
      isMobile,
      "The mobile owner journey covers the small-screen menu."
    );
    await seedSession(page);
    await openOwnProfile(page);
    await page.setViewportSize({ width: 600, height: 850 });
    await page
      .getByRole("button", { name: "Edit profile", exact: true })
      .press("Enter");
    for (const name of [
      "Profile cover",
      "Profile picture",
      "Profile name",
      "Classification",
      "About",
    ])
      await expect(
        page.getByRole("button", { name, exact: true })
      ).toBeVisible();
    await page.getByRole("button", { name: "About", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "About statement", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "About", exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expectNoHorizontalOverflow(page);
  });

  test("keeps a narrow profile editor draft when the viewport widens", async ({
    page,
    hasTouch,
  }) => {
    await seedSession(page);
    await openOwnProfile(page);
    await page.setViewportSize({ width: 600, height: 900 });
    const activate = (control: Locator) =>
      hasTouch ? control.tap() : control.click();
    await activate(
      page.getByRole("button", { name: "Edit profile", exact: true })
    );
    await activate(page.getByRole("button", { name: "About", exact: true }));
    const input = page.getByRole("textbox", {
      name: "About statement",
      exact: true,
    });
    await input.fill("Unsaved narrow editor draft");
    for (const width of [1024, 600, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(input).toBeVisible();
      await expect(input).toHaveValue("Unsaved narrow editor draft");
    }
    await page.keyboard.press("Escape");
    await expect(input).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Edit profile", exact: true })
    ).toBeFocused();
  });

  test("opens all fields on wide touch and hybrid screens", async ({
    page,
    isMobile,
    browserName,
    hasTouch,
  }, testInfo) => {
    const activate = (control: Locator) =>
      hasTouch ? control.tap() : control.click();
    if (!isMobile)
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "maxTouchPoints", {
          configurable: true,
          get: () => 5,
        });
      });
    await seedSession(page);
    await openOwnProfile(page);
    const edit = page.getByRole("button", {
      name: "Edit profile",
      exact: true,
    });
    const preferences = page.getByRole("link", {
      name: "Preferences",
      exact: true,
    });
    if (isMobile) {
      await page.setViewportSize({ width: 800, height: 900 });
      expect((await edit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await expectProfileTouchTarget(preferences);
      await activate(edit);
      await activate(page.getByRole("button", { name: "About", exact: true }));
      const back = page.getByRole("button", { name: "Back", exact: true });
      expect((await back.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await activate(back);
      const close = page.getByRole("button", { name: "Close", exact: true });
      expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await activate(close);
    }
    await page.setViewportSize({ width: 1024, height: 900 });
    if (isMobile) {
      expect((await edit.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await expectProfileTouchTarget(preferences);
    }
    await activate(edit);
    if (isMobile) {
      const close = page.getByRole("button", { name: "Close", exact: true });
      expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      for (const name of ["Gradient", "Image"]) {
        const tab = page.getByRole("tab", { name, exact: true });
        expect((await tab.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
    }
    await expect(
      page.getByRole("heading", { name: "Edit profile", exact: true })
    ).toBeVisible();
    const profileName = page.getByRole("textbox", {
      name: "Profile name",
      exact: true,
    });
    await expect(profileName).toBeVisible();
    // A sticky action bar used to cover the focused field on short screens.
    await page.setViewportSize({ width: 1024, height: 640 });
    await page.getByLabel("Upload image", { exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(profileName).toBeFocused();
    await expect(profileName).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        profileName.evaluate((field) => {
          const { left, width, bottom } = field.getBoundingClientRect();
          return (
            document.elementFromPoint(left + width / 2, bottom - 1) === field
          );
        })
      )
      .toBe(true);
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(
      page.getByRole("textbox", { name: "About statement", exact: true })
    ).toBeVisible();
    const aboutInput = page.getByRole("textbox", {
      name: "About statement",
      exact: true,
    });
    const colorLabel = page.getByText("Background Color 1", { exact: true });
    await expect(colorLabel).toHaveCSS("cursor", "pointer");
    for (const name of ["Background Color 1", "Background Color 2"]) {
      const input = page.getByLabel(name, { exact: true });
      await input.evaluate((element) => {
        // Capture native label activation without opening the OS color picker.
        element.addEventListener(
          "click",
          (event) => {
            event.preventDefault();
            element.dataset["pickerActivated"] = "true";
          },
          { once: true }
        );
      });
      const labelControl = page
        .getByLabel(name, { exact: true })
        .locator("../..");
      const position = { x: 2, y: 2 };
      if (hasTouch) await labelControl.tap({ position });
      else await labelControl.click({ position });
      await expect(input).toHaveAttribute("data-picker-activated", "true");
    }
    if (!isMobile) {
      const colorRow = page
        .getByLabel("Background Color 1", { exact: true })
        .locator("../..");
      const restingBackground = await colorRow.evaluate(
        (element) => getComputedStyle(element).backgroundColor
      );
      await colorLabel.hover();
      await expect(colorRow).not.toHaveCSS(
        "background-color",
        restingBackground
      );
      await aboutInput.focus();
      await aboutInput.hover();
      await expect(
        page
          .getByRole("textbox", { name: "About statement", exact: true })
          .locator("..")
      ).toHaveCSS("box-shadow", /rgb\(82, 139, 255\)/);
    }
    const gradient = await page
      .getByRole("tab", { name: "Gradient", exact: true })
      .boundingBox();
    const colorRow = await page
      .getByLabel("Background Color 1", { exact: true })
      .locator("../..")
      .boundingBox();
    expect(gradient).not.toBeNull();
    expect(colorRow).not.toBeNull();
    expect(Math.abs(gradient!.x - colorRow!.x)).toBeLessThanOrEqual(2);
    const memeSearch = page.getByRole("textbox", {
      name: "Select Meme",
      exact: true,
    });
    await expect(memeSearch).toBeVisible();
    const uploadChoice = page
      .getByLabel("Upload image", { exact: true })
      .locator("..");
    const memeBox = await memeSearch.boundingBox();
    const uploadBox = await uploadChoice.boundingBox();
    expect(memeBox?.height).toBeGreaterThanOrEqual(44);
    expect(memeBox?.width).toBeCloseTo(uploadBox!.width, 0);
    await expect(
      page
        .getByRole("region", { name: "Profile picture", exact: true })
        .getByText("or", { exact: true })
    ).toBeVisible();
    await page.getByLabel("Background Color 1", { exact: true }).focus();
    // WebKit uses Option-Tab to include native clickable controls.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    const secondColor = page.getByLabel("Background Color 2", { exact: true });
    if (browserName === "webkit") {
      // Native color wells are skipped in WebKit's sequential focus order:
      // https://bugs.webkit.org/show_bug.cgi?id=194756
      await expect(memeSearch).toBeFocused();
      // Keep keyboard modality while checking the native control's outline.
      await secondColor.focus();
    }
    await expect(secondColor).toBeFocused();
    await expect(secondColor).toHaveCSS("outline-style", "solid");
    await expect(secondColor).toHaveCSS("outline-width", "2px");
    await expect(secondColor).toHaveCSS("outline-offset", "2px");
    await expect(secondColor).toHaveCSS("outline-color", "rgb(82, 139, 255)");
    await page.screenshot({
      path: testInfo.outputPath("profile-color-keyboard-focus.png"),
    });
    await activate(
      page.getByRole("heading", { name: "Profile picture", exact: true })
    );
    await expect(
      page
        .getByRole("dialog", { name: "Edit profile", exact: true })
        .getByRole("list")
    ).toHaveCount(0);
    const aboutTop = await aboutInput.evaluate(
      (element: HTMLTextAreaElement) => element.offsetTop
    );
    const classification = page.getByRole("button", {
      name: /^Profile classification /,
    });
    await activate(classification);
    await expect(
      page
        .getByRole("dialog", { name: "Edit profile", exact: true })
        .getByRole("list")
    ).toBeVisible();
    await expect(
      page
        .getByRole("dialog", { name: "Edit profile", exact: true })
        .getByRole("list")
        .locator("../..")
    ).toHaveCSS("opacity", "1");
    await expect
      .poll(() =>
        aboutInput.evaluate((element: HTMLTextAreaElement) => element.offsetTop)
      )
      .toBe(aboutTop);
    await expectNoHorizontalOverflow(page);
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    await page.screenshot({
      path: testInfo.outputPath("profile-classification-overlay.png"),
    });
    await activate(classification);
    await expect(
      page
        .getByRole("dialog", { name: "Edit profile", exact: true })
        .getByRole("list")
    ).toHaveCount(0);
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    await page.screenshot({ path: testInfo.outputPath("profile-editor.png") });
    await classification.focus();
    await page.keyboard.press("Enter");
    await expect(classification).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
    await expect(
      page
        .getByRole("dialog", { name: "Edit profile", exact: true })
        .getByRole("list")
        .getByRole("button")
        .first()
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(classification).toBeFocused();
    await expect(classification).toHaveAttribute("aria-expanded", "false");
    await page
      .getByRole("textbox", { name: "About statement", exact: true })
      .fill("Unsaved touch QA draft");
    for (const width of [800, 1024, 800]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(aboutInput).toBeVisible();
      await expect(aboutInput).toHaveValue("Unsaved touch QA draft");
    }
    await activate(page.getByRole("button", { name: "Cancel", exact: true }));
    const discardDialog = page.getByRole("dialog", {
      name: "Discard your changes?",
      exact: true,
    });
    const background = await discardDialog
      .getByTestId("mobile-dialog-header")
      .evaluate((header) => {
        const surface = header.parentElement?.parentElement;
        return surface ? getComputedStyle(surface).backgroundColor : null;
      });
    expect(background).toMatch(/^rgb\(/);
    await expect
      .poll(() =>
        discardDialog.getByTestId("mobile-dialog-header").evaluate((header) => {
          let opacity = 1;
          let node: Element | null = header;
          while (node) {
            opacity *= Number(getComputedStyle(node).opacity);
            node = node.parentElement;
          }
          return opacity;
        })
      )
      .toBe(1);
    await page.screenshot({
      path: testInfo.outputPath("discard-profile-changes.png"),
    });
    const discard = page.getByRole("button", {
      name: "Discard changes",
      exact: true,
    });
    if (isMobile) {
      const keepEditing = page.getByRole("button", {
        name: "Keep editing",
        exact: true,
      });
      expect((await discard.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      expect((await keepEditing.boundingBox())?.height).toBeGreaterThanOrEqual(
        44
      );
    }
    await activate(discard);
    await expect(aboutInput).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Edit profile", exact: true })
    ).toBeFocused();
    await expectNoHorizontalOverflow(page);
  });

  for (const width of [1024, 390]) {
    test(`shows Meme search immediately while options load at ${width}px`, async ({
      page,
      baseURL,
    }, testInfo) => {
      await seedSession(page);
      await openOwnProfile(page);
      await page.setViewportSize({ width, height: 900 });
      let requestStarted = false;
      let release: (() => void) | undefined;
      const responseReady = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        `${getSandboxApiOrigin(baseURL)}/api/memes_lite`,
        async (route) => {
          requestStarted = true;
          await responseReady;
          await route.fulfill({
            json: {
              data: [
                {
                  id: 1,
                  name: "Fixture Meme",
                  animation: null,
                  contract: "0x0000000000000000000000000000000000000001",
                  icon: null,
                  image: `${baseURL}/6529bgwhite.svg`,
                  scaled: `${baseURL}/6529bgwhite.svg`,
                  thumbnail: `${baseURL}/6529bgwhite.svg`,
                  artist: null,
                },
              ],
            },
          });
        }
      );
      try {
        await page
          .getByRole("button", { name: "Edit profile", exact: true })
          .click();
        if (width < 1024) {
          await page
            .getByRole("button", { name: "Profile picture", exact: true })
            .click();
        }
        await expect.poll(() => requestStarted).toBe(true);
        const search = page.getByRole("textbox", {
          name: "Select Meme",
          exact: true,
        });
        await expect(search).toBeVisible();
        await expect(search).toBeEditable();
        if (width === 1024)
          await expect(
            page.getByText("Loading Memes…", { exact: true })
          ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Choose a Meme", exact: true })
        ).toHaveCount(0);
        await expect(
          page
            .getByLabel("Upload image", { exact: true })
            .locator("..")
            .locator("svg")
        ).toBeVisible();
        await page.screenshot({
          path: testInfo.outputPath("profile-meme-search-loading.png"),
          scale: "css",
        });
        await search.fill("Fixture");
        const noMatches = page.getByRole("status").filter({
          hasText: "No results",
        });
        await expect(noMatches).toHaveCount(0);
        release?.();
        const meme = page.getByRole("button", {
          name: "#1 Fixture Meme",
          exact: true,
        });
        await expect(meme).toBeVisible();
        await expect(search).toHaveValue("Fixture");
        await search.fill("Missing fixture");
        await expect(noMatches).toBeVisible();
        await expect(search).toBeFocused();
        await search.fill("Fixture");
        await expect(noMatches).toHaveCount(0);
        await expect(meme).toBeVisible();
        await meme.click();
        await expect(meme).toHaveCount(0);
        await expect(
          page.getByRole("img", { name: "Profile image", exact: true })
        ).toBeVisible();
        await expect(
          page.getByLabel("Upload image", { exact: true })
        ).toBeAttached();
        await expect(search).toBeEditable();
        await expect(
          page
            .getByLabel("Upload image", { exact: true })
            .locator("..")
            .getByRole("img", { name: "Profile image", exact: true })
        ).toBeVisible();
        const searchBox = await search.boundingBox();
        const previewBox = await page
          .getByRole("img", { name: "Profile image", exact: true })
          .boundingBox();
        expect(previewBox!.y).toBeGreaterThanOrEqual(
          searchBox!.y + searchBox!.height
        );
        await expect(
          page.getByRole("button", {
            name: width === 1024 ? "Save" : "Save PFP",
            exact: true,
          })
        ).toBeEnabled();
        await expectNoHorizontalOverflow(page);
        await expectAxeClean(page, { include: ['[role="dialog"]'] });
        await page.screenshot({
          path: testInfo.outputPath("profile-meme-search-selected.png"),
          scale: "css",
        });
        await page.getByLabel("Upload image", { exact: true }).setInputFiles({
          name: "replacement.png",
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDTsAAAAASUVORK5CYII=",
            "base64"
          ),
        });
        await expect(
          page.getByRole("img", { name: "Profile image", exact: true })
        ).toHaveAttribute("src", /^blob:/);
        await search.click();
        await expect(meme).toBeVisible();
        await meme.click();
        await expect(
          page.getByRole("img", { name: "Profile image", exact: true })
        ).not.toHaveAttribute("src", /^blob:/);
        if (width === 1024) {
          await page
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
          await page
            .getByRole("button", { name: "Discard changes", exact: true })
            .click();
        } else {
          await page
            .getByRole("button", { name: "Close", exact: true })
            .click();
        }
      } finally {
        release?.();
      }
    });
  }

  test("keeps the compact field editors consistent in the mobile menu", async ({
    page,
  }, testInfo) => {
    await seedSession(page);
    const viewport = { width: 390, height: 844 };
    // Native layout viewports must be initialized before hydration.
    if (isCapacitorSimulationProject(testInfo.project.name)) {
      await page.setViewportSize(viewport);
    }
    await openOwnProfile(page);
    await page.setViewportSize(viewport);
    await page
      .getByRole("button", { name: "Edit profile", exact: true })
      .click();
    const dialog = page.getByRole("dialog");
    await expect
      .poll(() =>
        dialog.getByTestId("mobile-dialog-header").evaluate((header) => {
          let opacity = 1;
          let node: Element | null = header;
          while (node) {
            opacity *= Number(getComputedStyle(node).opacity);
            node = node.parentElement;
          }
          return opacity;
        })
      )
      .toBe(1);
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    await page.screenshot({
      path: testInfo.outputPath("profile-mobile-menu.png"),
      scale: "css",
    });
    for (const target of [
      "Profile cover",
      "Profile picture",
      "Profile name",
      "Classification",
      "About",
    ]) {
      const row = dialog.getByRole("button", { name: target, exact: true });
      expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      await row.click();
      if (target === "Profile cover") {
        await expect(
          page.getByRole("tab", { name: "Gradient", exact: true })
        ).toHaveAttribute("aria-selected", "true");
        const input = page.getByLabel("Background Color 1", { exact: true });
        expect((await input.boundingBox())?.width).toBe(32);
        await page.getByRole("tab", { name: "Image", exact: true }).click();
        await expect(
          page.getByLabel("Upload profile cover", { exact: true })
        ).toBeAttached();
        await expect(
          page
            .getByLabel("Upload profile cover", { exact: true })
            .locator("..")
            .locator("svg")
        ).toBeVisible();
      } else if (target === "Profile picture") {
        await expect(
          page.getByRole("textbox", { name: "Select Meme", exact: true })
        ).toBeVisible();
        await expect(
          page.getByLabel("Upload image", { exact: true })
        ).toBeAttached();
        await expect(
          dialog.getByRole("button", { name: "Save PFP", exact: true })
        ).toBeDisabled();
      } else if (target === "Profile name") {
        await expect(
          page.getByRole("textbox", { name: "Username", exact: true })
        ).toBeVisible();
      } else if (target === "Classification") {
        await page
          .getByRole("button", { name: /^Profile classification / })
          .click();
        await expect(dialog.getByRole("list")).toBeVisible();
        await expect(dialog.getByRole("list").locator("../..")).toHaveCSS(
          "opacity",
          "1"
        );
      } else {
        await expect(
          page.getByRole("textbox", { name: "About statement", exact: true })
        ).toBeVisible();
      }
      const spacing = await page
        .getByTestId("mobile-dialog-header")
        .evaluate((header) => {
          const surface = header.parentElement?.parentElement;
          const heading = header.lastElementChild?.lastElementChild;
          const field =
            header.nextElementSibling?.querySelector("form")?.firstElementChild;
          if (!surface || !heading || !field)
            throw new Error("Missing editor layout");
          const surfaceBox = surface.getBoundingClientRect();
          const headingBox = heading.getBoundingClientRect();
          const fieldBox = field.getBoundingClientRect();
          return {
            headerGap: fieldBox.top - headingBox.bottom,
            leftGutter: fieldBox.left - surfaceBox.left,
            rightGutter: surfaceBox.right - fieldBox.right,
          };
        });
      expect(spacing.headerGap).toBeGreaterThanOrEqual(19);
      expect(spacing.leftGutter).toBeGreaterThanOrEqual(19);
      expect(spacing.rightGutter).toBeGreaterThanOrEqual(19);
      const save = page.getByRole("button", {
        name: target === "Profile picture" ? "Save PFP" : "Save",
        exact: true,
      });
      await expect(save).toBeInViewport();
      if (target === "Profile cover") {
        await page.setViewportSize({ width: 390, height: 520 });
        await expect(save).toBeInViewport({ ratio: 1 });
        await page.screenshot({
          path: testInfo.outputPath("profile-mobile-cover-short.png"),
          scale: "css",
        });
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await expectNoHorizontalOverflow(page);
      await expectAxeClean(page, { include: ['[role="dialog"]'] });
      await page.screenshot({
        path: testInfo.outputPath(
          `profile-mobile-${target.toLowerCase().replaceAll(" ", "-")}.png`
        ),
        scale: "css",
      });
      await page.getByRole("button", { name: "Back", exact: true }).click();
    }
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Edit profile", exact: true })
    ).toBeFocused();
  });

  for (const viewer of ["visitor", "logged out", "proxy"] as const) {
    test(`never flashes owner actions for ${viewer}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      if (viewer !== "logged out")
        await seedSession(page, viewer === "proxy" ? "grantor" : null);
      if (viewer === "visitor") {
        await page.route(
          `${getSandboxApiOrigin(baseURL)}/api/**identities/following-artist-0/subscriptions`,
          (route) => route.fulfill({ json: { actions: [] } })
        );
      }
      if (viewer === "proxy") {
        await page.route(
          `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/**`,
          (route) =>
            route.fulfill({
              json: [
                {
                  id: "proxy",
                  created_by: { id: "grantor", handle: "grantor", pfp: null },
                  granted_to: {
                    id: PROFILE_ID,
                    handle: "playwright",
                    pfp: null,
                  },
                  actions: [
                    {
                      action_type: "ALLOCATE_REP",
                      credit_amount: 50,
                      credit_spent: 0,
                      is_active: true,
                      accepted_at: 1,
                    },
                  ],
                },
              ],
            })
        );
      }
      await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
          if (document.querySelector('[aria-label="Edit profile"]')) {
            document.documentElement.dataset["aboutControlFlashed"] = "true";
          }
          if (
            document.querySelector('[data-testid="collected-purchase-actions"]')
          ) {
            document.documentElement.dataset["collectedActionsFlashed"] =
              "true";
          }
        });
        observer.observe(document, { childList: true, subtree: true });
      });
      if (viewer === "proxy") {
        await openOwnProfile(page, false);
      } else {
        await page.goto(
          viewer === "visitor" ? "/following-artist-0" : "/playwright"
        );
      }
      await expect(
        page.getByRole("navigation", { name: "Identity sections" })
      ).toBeVisible();
      if (viewer === "visitor") {
        await expect(
          page.getByRole("button", { name: "Follow", exact: true })
        ).toBeVisible();
      }
      await expect(
        page.getByRole("button", { name: "Edit profile", exact: true })
      ).toHaveCount(0);
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-about-control-flashed"
      );
      if (viewer === "proxy") {
        // A new document restores the saved proxy token before proxy details arrive.
        await page.goto("/playwright/collected?details=closed");
        await expect(
          page.getByRole("main").locator('[data-profile-section="Filters"]')
        ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
        await expectPersonalCollectedActionsAbsent(page);
        // The profile shell can render before the saved proxy has been restored.
        await expectResolvedProxy(page);
        await expectPersonalCollectedActionsAbsent(page);
        await expect(page.locator("html")).not.toHaveAttribute(
          "data-collected-actions-flashed"
        );
        await page.screenshot({
          path: testInfo.outputPath("collected-proxy.png"),
          fullPage: true,
        });
      }
    });
  }
});

async function expectResolvedProxy(page: Page) {
  const needsMenu = (page.viewportSize()?.width ?? 0) < 1024;
  if (needsMenu) {
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
  }
  const grantorProfile = page.getByRole("link", {
    name: "Open grantor profile",
    exact: true,
  });
  const accountMenu = page.getByRole("button", {
    name: "Open account and profiles menu",
    exact: true,
  });
  await expect(grantorProfile.or(accountMenu)).toBeVisible();
  if (await accountMenu.isVisible()) {
    await accountMenu.press("Enter");
    await expect(
      page.getByRole("button", { name: "grantor Proxy", exact: true })
    ).toHaveAttribute("aria-pressed", "true");
    await accountMenu.press("Enter");
  } else {
    await expect(grantorProfile).toBeVisible();
  }
  if (needsMenu) {
    const overlay = page.getByRole("button", {
      name: "Close menu overlay",
      exact: true,
    });
    // The drawer covers the overlay's center; activate its keyboard control.
    if (await overlay.isVisible()) await overlay.press("Enter");
    else
      await page
        .getByRole("button", { name: "Close menu", exact: true })
        .click();
    await expect(
      page.getByRole("button", { name: "Open menu", exact: true })
    ).toBeVisible();
  }
}

async function expectCollectedActionAlignment(page: Page) {
  const viewport = page.viewportSize();
  for (const width of [360, 390, 430, 520, 639, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const actions = await page
      .getByRole("link", { name: "Manage orders", exact: true })
      .evaluate((orders) => {
        const row = orders.parentElement!;
        const rowBounds = row.getBoundingClientRect();
        const complete = row.querySelector("a")!.getBoundingClientRect();
        const manage = orders.getBoundingClientRect();
        const style = getComputedStyle(row);
        const left = rowBounds.left + Number.parseFloat(style.paddingLeft);
        const right = rowBounds.right - Number.parseFloat(style.paddingRight);
        const naturalWidth = (element: Element) => {
          const measurement = element.cloneNode(true) as HTMLElement;
          measurement.style.position = "fixed";
          measurement.style.visibility = "hidden";
          measurement.style.setProperty("width", "max-content", "important");
          measurement.style.setProperty("min-width", "0", "important");
          measurement.style.setProperty("max-width", "none", "important");
          row.appendChild(measurement);
          const width = measurement.getBoundingClientRect().width;
          measurement.remove();
          return width;
        };
        return {
          // Intrinsic sizes cannot inherit a full-width flex-item regression.
          fits:
            right - left >=
            naturalWidth(row.querySelector("a")!) +
              naturalWidth(orders) +
              Number.parseFloat(style.columnGap),
          centers: Math.abs(
            complete.y + complete.height / 2 - manage.y - manage.height / 2
          ),
          leftInset: Math.abs(complete.left - left),
          rightInset: Math.abs(manage.right - right),
          stackedLeftInset: Math.abs(manage.left - left),
          stackedGap: manage.top - complete.bottom,
        };
      });
    expect(actions.leftInset).toBeLessThanOrEqual(1);
    if (actions.fits) {
      expect(actions.centers).toBeLessThanOrEqual(1);
      expect(actions.rightInset).toBeLessThanOrEqual(1);
    } else {
      expect(actions.stackedLeftInset).toBeLessThanOrEqual(1);
      expect(actions.stackedGap).toBeGreaterThanOrEqual(8);
    }
    await expectNoHorizontalOverflow(page);
  }
  if (viewport) await page.setViewportSize(viewport);
}

async function holdConnectedIdentity(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const identityResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname
      .toLowerCase()
      .endsWith(`/identities/${WALLET.toLowerCase()}`)
  );
  // This query is enabled only after AuthProvider has accepted the connected identity.
  const connectedProfileRead = page.waitForResponse((response) =>
    /\/profiles\/playwright\/proxies\/?$/.test(new URL(response.url()).pathname)
  );
  await page.route(
    new RegExp(`/identities/${WALLET}/?$`, "i"),
    async (route) => {
      await held;
      await route.continue();
    }
  );
  return async () => {
    release();
    const response = await identityResponse;
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      id: PROFILE_ID,
      handle: "playwright",
    });
    await response.finished();
    expect((await connectedProfileRead).status()).toBe(200);
  };
}

async function expectSeasonOneCollectedSource(page: Page) {
  await expectUrlState(
    page,
    (url) =>
      url.pathname === "/playwright/collected" &&
      url.searchParams.get("collection") === "memes" &&
      url.searchParams.get("szn") === "1" &&
      url.searchParams.get("details") === "closed"
  );
  await expect(
    page.getByRole("button", { name: "Season: SZN1", exact: true })
  ).toBeVisible();
}

async function installCollectedArtwork(page: Page) {
  // Real card rows keep the source scrollable at the full geometry-test height.
  const cards: CollectedCard[] = Array.from({ length: 12 }, (_, index) => ({
    collection: CollectedCollectionType.MEMES,
    token_id: index + 1,
    token_name: `Season 1 artwork ${index + 1}`,
    img: "/artwork-documentation/examples/an-alteration.png",
    tdh: index === 0 ? 10_623 : 1,
    rank: index === 0 ? 219 : index + 1,
    seized_count: 1,
    szn: "1",
  }));
  await page.route(/\/api\/+profiles\/[^/]+\/collected(?:\?|$)/, (route) =>
    route.fulfill({
      json: { data: cards, count: cards.length, page: 1, next: false },
    })
  );
}

async function installCollectedTransferWallet(page: Page) {
  // Selection requires a connected wallet as well as the seeded profile session.
  // This isolated provider cannot sign or submit any transaction.
  await page.addInitScript((address) => {
    const events = new EventTarget();
    const provider = {
      async request({ method }: { method: string }) {
        switch (method) {
          case "eth_accounts":
          case "eth_requestAccounts":
            return [address];
          case "eth_chainId":
            return "0x1";
          case "net_version":
            return "1";
          case "eth_getBalance":
            return "0x0";
          default:
            throw new Error(
              `Unsupported layout-fixture wallet method: ${method}`
            );
        }
      },
      on(event: string, listener: EventListener) {
        events.addEventListener(event, listener);
      },
      removeListener(event: string, listener: EventListener) {
        events.removeEventListener(event, listener);
      },
    };
    const announce = () =>
      globalThis.dispatchEvent(
        new CustomEvent("eip6963:announceProvider", {
          detail: {
            info: {
              uuid: "00000000-0000-4000-8000-000000000529",
              name: "Profile layout QA wallet",
              icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E",
              rdns: "io.6529.profile-layout-qa",
            },
            provider,
          },
        })
      );
    Object.defineProperty(globalThis, "ethereum", {
      value: provider,
      configurable: true,
    });
    globalThis.addEventListener("eip6963:requestProvider", announce);
    announce();
  }, WALLET);
}

async function openOwnCollected(page: Page) {
  await openOwnProfile(page);
  await page
    .getByRole("navigation", { name: "Identity sections" })
    .getByRole("link", { name: "Collected", exact: true })
    .click();
  await expect(
    page.getByRole("main").locator('[data-profile-section="Filters"]')
  ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
}

test.describe("Collected personal actions @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Collected owner actions require the isolated mock API."
  );
  test.beforeEach(async ({ page, baseURL }) => {
    await installHostedWalletReads(page);
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/**identities/*/subscriptions`,
      (route) => route.fulfill({ json: { actions: [] } })
    );
  });

  for (const viewer of ["anonymous", "visitor"] as const) {
    test(`omits the actions and their row for the ${viewer} view`, async ({
      page,
    }, testInfo) => {
      if (viewer === "visitor") await seedSession(page);
      const finishIdentityRestore =
        viewer === "visitor" ? await holdConnectedIdentity(page) : null;
      const handle = viewer === "visitor" ? "following-artist-0" : "playwright";
      try {
        await page.goto(`/${handle}/collected?collection=memes&details=closed`);
        await expect(
          page.getByRole("main").locator('[data-profile-section="Filters"]')
        ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
        await expectPersonalCollectedActionsAbsent(page);
      } finally {
        await finishIdentityRestore?.();
      }
      // Repeat after the connected profile has resolved, rather than only during loading.
      await expectPersonalCollectedActionsAbsent(page);
      await page.getByRole("button", { name: "Details", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Hide Details", exact: true })
      ).toBeVisible();
      await expectPersonalCollectedActionsAbsent(page);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`collected-${viewer}.png`),
        fullPage: true,
      });
    });
  }

  test("Collected design keeps wrapped metrics, bottom Details and sticky swipe filters", async ({
    page,
    baseURL,
    hasTouch,
    request,
  }, testInfo) => {
    const activate = (control: Locator) =>
      hasTouch ? control.tap() : control.click();
    await hideNextDevOverlay(page.context());
    await seedSession(page);
    await installCollectedArtwork(page);
    const api = getSandboxApiOrigin(baseURL);
    expect(
      (await request.post(`${api}/__composer-sandbox/collected-stats`)).ok()
    ).toBe(true);
    const mobile = (page.viewportSize()?.width ?? 0) < 768;
    if (!mobile) await installCollectedTransferWallet(page);
    const summary = page
      .getByRole("main")
      .locator("[data-profile-shell]")
      .locator('[data-profile-section="Collection summary"]');
    const filters = page
      .getByRole("main")
      .locator("[data-profile-shell]")
      .locator('[data-profile-section="Filters"]');
    try {
      await finishHostedWalletInitialization(page, () =>
        page.goto("/playwright/collected?details=closed")
      );
      const metricRow = page
        .getByRole("main")
        .locator("[data-profile-shell]")
        .locator('[data-profile-section="Collection summary"]')
        .locator('[data-profile-section-anchor="Collection summary"]')
        .locator(":scope > div");
      await expect(
        page
          .getByRole("main")
          .locator("[data-profile-shell]")
          .locator('[data-profile-section="Collection summary"]')
          .locator('[data-profile-section-anchor="Collection summary"]')
          .locator(":scope > div > *")
      ).toHaveText([
        "x5,764Memes·unique x578",
        "x1Meme Sets",
        "x62NextGen",
        "x3Gradients",
        "x1.76Boost",
      ]);
      const memes = summary.getByRole("button", { name: /Memes.*unique/ });
      await expect(memes.getByText("x5,764", { exact: true })).toHaveText(
        "x5,764"
      );
      await expect(memes.getByText("Memes", { exact: true })).toHaveCSS(
        "text-transform",
        "none"
      );
      await expect(metricRow).toHaveCSS("flex-wrap", "wrap");
      expect(
        await metricRow.evaluate((el) => el.scrollWidth - el.clientWidth)
      ).toBeLessThanOrEqual(1);
      const details = summary.getByRole("button", {
        name: "Details",
        exact: true,
      });
      const seasons = summary.getByText("Seasons", { exact: true });
      const positions = await summary.evaluate((el) => {
        const season = Array.from(el.querySelectorAll("*")).find(
          (node) => node.textContent === "Seasons"
        );
        const toggle = el.querySelector('[data-profile-action="Details"]');
        return Boolean(
          season &&
          toggle &&
          season.compareDocumentPosition(toggle) &
            Node.DOCUMENT_POSITION_FOLLOWING
        );
      });
      expect(positions).toBe(true);
      await expect(seasons).toBeVisible();
      await expect(details).toHaveCSS(
        "width",
        `${await summary.evaluate((el) => el.clientWidth)}px`
      );
      await activate(details);
      const hide = summary.getByRole("button", {
        name: "Hide Details",
        exact: true,
      });
      await expect(hide).toHaveAttribute("aria-expanded", "true");
      await expect(
        page
          .getByRole("main")
          .locator("[data-profile-shell]")
          .locator(`[id="${await hide.getAttribute("aria-controls")}"]`)
      ).toBeVisible();
      await activate(hide);
      await expect(details).toHaveAttribute("aria-expanded", "false");
      for (const [label, collection] of [
        ["NextGen", "nextgen"],
        ["Gradients", "gradients"],
        ["Memes", "memes"],
      ]) {
        await activate(
          summary.getByRole("button", { name: new RegExp(label!) }).first()
        );
        await expectUrlState(
          page,
          (url) => url.searchParams.get("collection") === collection
        );
      }
      await expect(memes).toHaveAttribute("aria-pressed", "true");
      await expect(memes.getByText("Memes", { exact: true })).toHaveCSS(
        "color",
        "rgb(236, 236, 238)"
      );
      const firstCard = page
        .getByRole("list", { name: "Collected cards", exact: true })
        .locator("li")
        .first();
      await expect(firstCard).toBeVisible();
      const heading = firstCard.getByRole("heading", {
        level: 3,
        name: "Season 1 artwork 1",
      });
      await expect(heading).toBeVisible();
      const rowTop = (text: string) =>
        firstCard
          .getByText(text, { exact: true })
          .evaluate((element) => element.getBoundingClientRect().top);
      const collectionTop = await rowTop("The Memes");
      const tdhTop = await rowTop("10,623 TDH");
      expect((await heading.boundingBox())!.y).toBeLessThan(collectionTop);
      expect(await rowTop("#1")).toBeCloseTo(collectionTop, 0);
      expect(await rowTop("1x")).toBeCloseTo(collectionTop, 0);
      expect(tdhTop).toBeGreaterThan(collectionTop);
      expect(await rowTop("Rank 219")).toBeCloseTo(tdhTop, 0);
      await expect(firstCard.getByText("The Memes", { exact: true })).toHaveCSS(
        "text-transform",
        "none"
      );
      await expect(firstCard.getByRole("img").locator("..")).toHaveCSS(
        "background-color",
        "rgb(0, 0, 0)"
      );
      await expect(firstCard.getByText("#1", { exact: true })).toHaveCSS(
        "font-variant-numeric",
        "normal"
      );
      await expect(firstCard.getByText("Rank 219", { exact: true })).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      if (mobile) {
        const scrollRow = page
          .getByRole("main")
          .locator("[data-profile-shell]")
          .locator('[data-profile-section="Filters"]')
          .locator('[class*="tw-overflow-x-auto"]');
        const bounds = await scrollRow.boundingBox();
        const shell = await page
          .getByRole("main")
          .locator("[data-profile-shell]")
          .boundingBox();
        expect(Math.abs(bounds!.x - shell!.x)).toBeLessThanOrEqual(1);
        expect(
          Math.abs(bounds!.x + bounds!.width - shell!.x - shell!.width)
        ).toBeLessThanOrEqual(1);
        await expect(
          filters.getByRole("button", {
            name: "Scroll filters right",
            exact: true,
          })
        ).toBeHidden();
        await expect(
          filters.getByRole("button", {
            name: "Scroll filters left",
            exact: true,
          })
        ).toBeHidden();
        const gap = await scrollRow.evaluate((row) => {
          const content = row.firstElementChild!;
          const first = content.children[0]!.getBoundingClientRect();
          const address = content.children[1]!.getBoundingClientRect();
          return {
            gap: address.x - first.right,
            expected: Number.parseFloat(getComputedStyle(content).columnGap),
          };
        });
        expect(gap.gap).toBeCloseTo(gap.expected, 0);
        await page
          .getByRole("list", { name: "Collected cards", exact: true })
          .locator("li")
          .last()
          .scrollIntoViewIfNeeded();
        const sticky = await filters.evaluate((el) => {
          const tabs = document
            .querySelector("[data-profile-tabs-scroll]")!
            .closest("nav")!;
          return {
            filterTop: el.getBoundingClientRect().top,
            tabsBottom: tabs.getBoundingClientRect().bottom,
            position: getComputedStyle(el).position,
          };
        });
        expect(sticky.position).toBe("sticky");
        expect(
          Math.abs(sticky.filterTop - sticky.tabsBottom)
        ).toBeLessThanOrEqual(1);
        await scrollRow.evaluate((row) => {
          row.scrollLeft = row.scrollWidth;
        });
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("collected-sticky-filters.png"),
          animations: "disabled",
          scale: "css",
        });
        await scrollRow.evaluate((row) => {
          row.scrollLeft = 0;
        });
      } else await expect(filters).toHaveCSS("position", "static");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(memes).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("collected-design.png"),
        fullPage: true,
        animations: "disabled",
        scale: "css",
      });
      const chooseFilter = async (label: string, option: string) => {
        if (
          (page.viewportSize()?.width ?? 0) >= 1024 &&
          label !== "Collection"
        ) {
          await activate(
            filters
              .getByRole("tablist", { name: label, exact: true })
              .getByRole("tab", { name: option, exact: true })
          );
        } else {
          await activate(
            filters.getByRole("button", { name: new RegExp(`^${label}:`) })
          );
          await activate(
            page.getByRole("menuitem", { name: option, exact: true })
          );
        }
      };
      for (const [label, collection] of [
        ["Meme Lab", "memelab"],
        ["All Collections", null],
        ["The Memes", "memes"],
      ] as const) {
        await chooseFilter("Collection", label);
        await expectUrlState(
          page,
          (url) => url.searchParams.get("collection") === collection
        );
      }
      await chooseFilter("Sort By", "Rank");
      await expectUrlState(
        page,
        (url) => url.searchParams.get("sort-by") === "rank"
      );
      await page.route("**/api/xtdh/tokens?**", (route) =>
        route.fulfill({ json: { data: [], page: 1, next: false, count: 0 } })
      );
      await page.route("**/api/xtdh/collections?**", (route) =>
        route.fulfill({ json: { data: [], page: 1, next: false, count: 0 } })
      );
      await chooseFilter("View", "Network");
      await expectUrlState(
        page,
        (url) =>
          url.searchParams.get("collection") === "network" &&
          !url.searchParams.has("sort-by")
      );
      await expect(summary.getByText("Memes", { exact: true })).toBeVisible();
      // Network view offers no sort: xTDH sorting was removed.
      await expect(
        filters.getByRole("tablist", { name: "Sort By", exact: true })
      ).toHaveCount(0);
      await expect(
        filters.getByRole("button", { name: /^Sort By:/ })
      ).toHaveCount(0);
      await expect(
        filters.getByRole("button", { name: /^Address:/ })
      ).toHaveCount(0);
      await chooseFilter("View", "Native");
      await expectUrlState(
        page,
        (url) => url.searchParams.get("collection") === null
      );
      await expect(
        filters.getByRole("button", { name: /^Address:/ })
      ).toBeVisible();
      if (!mobile) {
        await filters
          .getByRole("button", { name: "Transfer", exact: true })
          .click();
        await expect(
          filters.getByRole("button", { name: "Exit Transfer", exact: true })
        ).toBeVisible();
        await expect(
          firstCard.getByRole("button", {
            name: "Select NFT for transfer",
            exact: true,
          })
        ).toBeVisible();
        await firstCard
          .getByRole("button", { name: "Select NFT for transfer", exact: true })
          .click();
        await expect(
          firstCard.getByRole("button", {
            name: "Decrease quantity",
            exact: true,
          })
        ).toBeVisible();
        await expect(firstCard.getByText("#1", { exact: true })).toBeVisible();
        await filters
          .getByRole("button", { name: "Exit Transfer", exact: true })
          .click();
      }
      // A profile with only Boost still has a usable summary and Details toggle.
      expect(
        (await request.delete(`${api}/__composer-sandbox/collected-stats`)).ok()
      ).toBe(true);
      await page.goto("/following-artist-0/collected?details=closed");
      await expect(summary.getByText("Boost", { exact: true })).toBeVisible();
      await expect(summary.getByText("Memes", { exact: true })).toHaveCount(0);
      await expect(
        summary.getByRole("button", { name: "Details", exact: true })
      ).toBeVisible();
    } finally {
      await request.delete(`${api}/__composer-sandbox/collected-stats`);
    }
  });

  test("keeps owner action alignment, filters and Back restoration", async ({
    page,
  }, testInfo) => {
    // Two initially cold destination routes compile in this local dev-server pack.
    test.setTimeout(90_000);
    await seedSession(page);
    await installCollectedArtwork(page);
    await openOwnCollected(page);
    await page.screenshot({
      path: testInfo.outputPath("collected-owner.png"),
      fullPage: true,
    });
    if (testInfo.project.name === "capacitor-ios-sim") {
      await expectPersonalCollectedActionsAbsent(page);
      return;
    }
    await expect(page.getByTestId("collected-purchase-actions")).toBeVisible();
    await expectCollectedActionAlignment(page);
    const isNative = isCapacitorSimulationProject(testInfo.project.name);
    for (const action of ["Manage orders", "Complete my set"]) {
      await page.goto(
        "/playwright/collected?collection=memes&szn=1&details=closed"
      );
      await expectSeasonOneCollectedSource(page);
      const link = page.getByRole("link", { name: action, exact: true });
      await expect(
        page
          .getByRole("list", { name: "Collected cards", exact: true })
          .getByRole("listitem")
      ).toHaveCount(12);
      await link.click({ trial: true });
      await page.evaluate(() =>
        globalThis.scrollTo({ top: 100, behavior: "instant" })
      );
      await link.scrollIntoViewIfNeeded();
      await expect(link).toBeInViewport({ ratio: 1 });
      const readPosition = () =>
        link.evaluate((element) => ({
          scrollY: globalThis.scrollY,
          linkTop: element.getBoundingClientRect().top,
        }));
      const source = await readPosition();
      expect(source.scrollY).toBeGreaterThan(0);
      const evidenceName = action.toLowerCase().replaceAll(" ", "-");
      await page.screenshot({
        path: testInfo.outputPath(
          `collected-${evidenceName}-scrolled-source.png`
        ),
        scale: "css",
      });
      const destination = new URL(
        (await link.getAttribute("href"))!,
        page.url()
      );
      expect(destination.searchParams.has("returnTo")).toBe(isNative);
      await link.click();
      await expect(page).toHaveURL(
        (url) =>
          url.pathname ===
          (action === "Manage orders" ? "/collect/orders" : "/collect"),
        { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
      );
      await expect(
        page.getByRole("heading", {
          name: action === "Manage orders" ? "Orders" : "Build your collection",
          exact: true,
        })
      ).toBeVisible();
      if (action === "Complete my set") {
        await expectUrlState(
          page,
          (url) =>
            url.searchParams.get("collection") === "memes" &&
            url.searchParams.get("intent") === "season" &&
            url.searchParams.get("definition") === "1"
        );
        await expect(
          page.getByRole("form", { name: "Complete a season", exact: true })
        ).toBeVisible();
        if ((page.viewportSize()?.width ?? 0) < 1024) {
          await expect(
            page.getByRole("button", { name: "Season Season 1", exact: true })
          ).toBeEnabled();
        } else {
          const season = page.getByRole("combobox", {
            name: "Season",
            exact: true,
          });
          await expect(season).toBeEnabled();
          await expect(season).toHaveValue("Season 1");
        }
      }
      if (isNative) {
        await page.getByRole("button", { name: "Back", exact: true }).click();
      } else {
        await expect(
          page.getByRole("button", { name: "Back", exact: true })
        ).toHaveCount(0);
        await page.goBack();
      }
      await expectSeasonOneCollectedSource(page);
      if (isNative) {
        await expect(link).toBeFocused();
        await expect(link).toBeInViewport();
      }
      let restored = await readPosition();
      if (!isNative) {
        await expect
          .poll(async () => {
            restored = await readPosition();
            return Math.max(
              Math.abs(restored.scrollY - source.scrollY),
              Math.abs(restored.linkTop - source.linkTop)
            );
          })
          .toBeLessThanOrEqual(2);
      }
      await testInfo.attach(`collected-${evidenceName}-scroll`, {
        body: JSON.stringify({
          source,
          restored,
          nativeFocusRestoration: isNative,
        }),
        contentType: "application/json",
      });
      await page.screenshot({
        path: testInfo.outputPath(`collected-${evidenceName}-returned.png`),
        scale: "css",
      });
    }
  });

  test("Android Back remains usable after returning from Orders to the owner profile", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "capacitor-android-sim",
      "Android app Back contract"
    );
    await seedSession(page);
    await openOwnCollected(page);
    await page
      .getByRole("link", { name: "Manage orders", exact: true })
      .click();
    await expectUrlState(page, (url) => url.pathname === "/collect/orders");
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expectUrlState(
      page,
      (url) => url.pathname === "/playwright/collected"
    );
    await expect(
      page.getByRole("button", { name: "Back", exact: true })
    ).toBeEnabled();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expectUrlState(page, (url) => url.pathname === "/about");
  });
});
