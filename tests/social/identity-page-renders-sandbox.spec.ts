import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import {
  IDENTITY_PAGE_DOCUMENT,
  IDENTITY_PAGE_FIXTURE as fixture,
  IDENTITY_PAGE_IMPORTED_DOCUMENT,
  routeIdentityPageGateway,
  serveIdentityPageGateway,
  type GatewayState,
} from "../support/identityPageGateway";
import {
  getSandboxApiOrigin,
  hideNextDevOverlay,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

// The sandbox API's identity page answers, also served in the browser so
// the browser's reads always match this file.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const identityPageApi = require("../support/identityPageSandbox.cjs") as {
  handleIdentityPageRead: (
    pathname: string,
    url: URL,
    res: unknown,
    write: (res: unknown, payload: unknown) => boolean
  ) => boolean;
};

/**
 * The identity page on made-up identities, every tab, at 1440 and 390 CSS
 * pixels: "northlight" on its own page and seen signed out, and
 * "quietharbor", with two validators on one wallet, seen by northlight.
 * Each tab is checked for console errors, horizontal overflow, requests to
 * hosts other than this machine, and text under 12 px, and saved as a
 * full-page and a first-screen picture. 6529.io has one (dark) theme.
 * At each width, northlight's TDH item and ring caption are measured with
 * the chain's identity read held and then answered. Apart from those,
 * northlight's ring with eight wallets at 320.
 */

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "The identity page renders run against the local sandbox only."
);

const RENDER_DIR =
  process.env["IDENTITY_PAGE_RENDER_DIR"] ??
  path.join(process.cwd(), "test-results", "identity-page-renders");
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
/**
 * Console lines the sandbox itself causes, listed in INDEX.txt but not
 * counted: its API has no live-updates socket, and the spec blocks the
 * wallet library's outside hosts (which it lists on their own).
 */
const SANDBOX_NOISE = [
  /^WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/.*failed/,
  /^Failed to load resource: net::ERR_BLOCKED_BY_CLIENT/,
  /^\[Reown Config\] Failed to fetch remote project configuration/,
  /^Failed to fetch usage/,
];
/**
 * The wallet library asks these for its settings on every page. The spec
 * blocks them, so nothing leaves this machine; INDEX.txt lists them.
 */
const WALLET_LIBRARY_HOSTS = new Set([
  "rpc.walletconnect.org",
  "api.web3modal.org",
  "pulse.walletconnect.org",
]);
const isSandboxNoise = (text: string) =>
  SANDBOX_NOISE.some((pattern) => pattern.test(text));
const north = fixture.northlight;
const quiet = fixture.quietharbor;

/**
 * The page's switch as the server was started: off as it ships (no
 * Transactions shortcuts), or on. The same variable the server reads.
 */
const SWITCHES_ON = process.env["PLAYWRIGHT_IDENTITY_PAGE_SWITCHES"] === "on";
/** Only these tabs, when set (a comma list, "identity" for the first). */
const ONLY_TABS = process.env["IDENTITY_PAGE_RENDER_TABS"]
  ? new Set(process.env["IDENTITY_PAGE_RENDER_TABS"].split(","))
  : null;

type Scenario = {
  readonly name: string;
  readonly handle: string;
  /** The signed-in wallet; null: signed out. */
  readonly session: string | null;
  readonly own: boolean;
  /** How the gateway answers; the fixture when left out. */
  readonly gateway?: GatewayState;
  /** Only these tabs; every tab when left out. */
  readonly tabs?: readonly string[];
  /** Whether "Nothing waits" shows its box; own pages only, when left out. */
  readonly needsYou?: boolean;
  /** Wallets marked as running validators, and the validator count. */
  readonly validators?: { readonly wallets: number; readonly count: string };
};

/** northlight's About, banner colours and website on 6529.io. */
const SITE_VALUES = {
  about: "Collecting since 2021. Mostly Memes, some generative art.",
  banner1: "#1f3a8a",
  banner2: "#0f766e",
  website: "https://northlight.example",
} as const;

/** `#rrggbb` as the browser computes a colour: rgb(r, g, b). */
const rgb = (color: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16)).join(", ")})`;

/** A link-preview bot that Next's htmlLimitedBots list names. */
const PREVIEW_BOT_USER_AGENT = "Twitterbot/1.0";

/** The <head> of some HTML, or "" where it has none. */
const headOf = (html: string): string => {
  const start = html.indexOf("<head");
  const end = html.indexOf("</head>");
  return start === -1 || end === -1 ? "" : html.slice(start, end + 7);
};

/** A meta tag's content as Next writes it, or null where it isn't there. */
const metaContent = (
  html: string,
  attribute: "name" | "property",
  key: string
): string | null =>
  new RegExp(`<meta ${attribute}="${key}" content="([^"]*)"`).exec(html)?.[1] ??
  null;

/**
 * The browser's own reads of the identity's document and, for the
 * import's document, of the import's status; null in a scenario with no
 * document. Set up before the page opens.
 */
function documentReadsOf(page: Page, gateway: GatewayState | undefined) {
  if (gateway !== "profile-document" && gateway !== "imported-document") {
    return null;
  }
  const read = (path: (pathname: string) => boolean) =>
    page.waitForResponse((response) => path(new URL(response.url()).pathname), {
      timeout: 240_000,
    });
  return Promise.all([
    read((pathname) => pathname.includes("/v1/docs/")),
    ...(gateway === "imported-document"
      ? [read((pathname) => pathname.endsWith("/v1/membership"))]
      : []),
  ]);
}

/**
 * The header shows this About, banner and website, and nothing of the
 * import's older document.
 */
async function expectHeaderContent(
  page: Page,
  shown: {
    readonly about: string;
    readonly banner1: string;
    readonly banner2: string;
    readonly website: string;
  }
) {
  const about = page.getByRole("main").locator("#profile-about");
  await expect(about).toContainText(shown.about, { timeout: 30_000 });
  await expect(about).not.toContainText(IDENTITY_PAGE_IMPORTED_DOCUMENT.about);
  // The server writes the colours as given, the browser as rgb(): read
  // the computed value, the same either way.
  expect(
    await page
      .getByRole("main")
      .locator("[data-profile-banner] div[style*='linear-gradient']")
      .evaluate((element) => getComputedStyle(element).backgroundImage)
  ).toContain(`${rgb(shown.banner1)} 0%, ${rgb(shown.banner2)} 100%`);
  const website = page
    .getByRole("main")
    .locator("a[data-header-website]:visible");
  await expect(website).toHaveAttribute("href", new URL(shown.website).href);
  // And it stays so once the page has settled: nothing read later brings
  // the import's About back. Read the About over two seconds.
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
  const abouts: string[] = [];
  await expect
    .poll(
      async () => {
        abouts.push((await about.textContent()) ?? "");
        return abouts.length;
      },
      { intervals: [250], timeout: 10_000 }
    )
    .toBeGreaterThanOrEqual(9);
  expect(
    abouts.filter(
      (text) =>
        !text.includes(shown.about) ||
        text.includes(IDENTITY_PAGE_IMPORTED_DOCUMENT.about)
    )
  ).toEqual([]);
}

const SCENARIOS: readonly Scenario[] = [
  {
    name: "northlight-own",
    handle: north.handle,
    session: north.primary,
    own: true,
  },
  {
    name: "northlight-signed-out",
    handle: north.handle,
    session: null,
    own: false,
  },
  {
    name: "quietharbor-seen-by-northlight",
    handle: quiet.handle,
    session: north.primary,
    own: false,
  },
  // The states, with the switches as they ship.
  ...(SWITCHES_ON
    ? []
    : ([
        {
          name: "state-new-identity-not-on-the-chain-yet",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "not-on-chain",
          tabs: ["identity", "wallets", "validators", "control"],
          // A wallet waiting to claim, or in a shared wallet, is read by
          // the wallet, so it still needs you before the identity is on
          // the chain.
        },
        {
          name: "state-no-validators",
          handle: quiet.handle,
          session: north.primary,
          own: false,
          gateway: "no-validators",
          tabs: ["identity", "wallets", "validators"],
          validators: { wallets: 0, count: "0" },
        },
        {
          name: "state-gateway-down",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "down",
          tabs: ["identity", "wallets", "validators", "control"],
          // It says it couldn't read what waits for you.
          needsYou: true,
        },
        {
          name: "state-no-signing-rules",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "no-rules",
          tabs: ["wallets", "control"],
        },
        {
          name: "state-rules-need-two-wallets",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "rules-need-two",
          tabs: ["wallets"],
        },
        {
          name: "state-control-read-failed",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "control-down",
          tabs: ["wallets", "control"],
        },
        {
          name: "state-nothing-waits",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "nothing-waits",
          tabs: ["identity"],
          needsYou: false,
        },
        {
          // Its About, banner colours and website from the profile document
          // it signed on the chain, over 6529.io's.
          name: "state-profile-document",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "profile-document",
          tabs: ["identity"],
        },
        {
          // Still on the import's own document: 6529.io's values stay.
          name: "state-imported-document",
          handle: north.handle,
          session: north.primary,
          own: true,
          gateway: "imported-document",
          tabs: ["identity"],
        },
      ] satisfies Scenario[])),
];

// 1440 and 390 by default; IDENTITY_PAGE_RENDER_WIDTHS picks others, such
// as a 360 phone.
const ALL_WIDTHS = [
  { name: "1440", viewport: { width: 1440, height: 900 }, mobile: false },
  { name: "390", viewport: { width: 390, height: 844 }, mobile: true },
  { name: "360", viewport: { width: 360, height: 780 }, mobile: true },
] as const;
const WIDTH_NAMES = new Set(
  (process.env["IDENTITY_PAGE_RENDER_WIDTHS"] ?? "1440,390").split(",")
);
const WIDTHS = ALL_WIDTHS.filter((width) => WIDTH_NAMES.has(width.name));

async function seedSession(context: BrowserContext, wallet: string) {
  const jwt = [
    Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url"
    ),
    Buffer.from(
      JSON.stringify({ sub: wallet, role: null, exp: 2000000000 })
    ).toString("base64url"),
    "",
  ].join(".");
  await context.addInitScript(
    ({ address, jwt, profileId, handle }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
      localStorage.setItem("6529-wallet-active-address", address);
      localStorage.setItem(
        "6529-wallet-accounts",
        JSON.stringify([
          {
            address,
            jwt,
            role: null,
            refreshToken: null,
            authSessionVersion: "v2",
            profileId,
            profileHandle: handle,
          },
        ])
      );
    },
    { address: wallet, jwt, profileId: north.profileId, handle: north.handle }
  );
}

async function seedSignedOut(context: BrowserContext) {
  await context.addInitScript(() => {
    document.cookie = "essential-cookies-consent=true; path=/";
    document.cookie = "performance-cookies-consent=false; path=/";
  });
}

/** Visible text in `root` set under 12 px, as "size: text". */
async function smallText(page: Page, selector: string): Promise<string[]> {
  return page.evaluate((rootSelector) => {
    const found: string[] = [];
    for (const root of document.querySelectorAll(rootSelector)) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim();
        const element = node.parentElement;
        if (!text || !element) continue;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const hidden =
          rect.width === 0 ||
          rect.height === 0 ||
          style.visibility === "hidden" ||
          style.clip === "rect(0px, 0px, 0px, 0px)" ||
          element.closest("[aria-hidden='true'],svg") !== null;
        const size = Number.parseFloat(style.fontSize);
        if (!hidden && size < 12) {
          found.push(`${size}px: ${text.slice(0, 60)}`);
        }
      }
    }
    return [...new Set(found)];
  }, selector);
}

async function routeIdentityPageApi(
  page: Page,
  baseURL: string | undefined,
  transform?: (url: URL, body: unknown) => unknown,
  display?: () => string
) {
  const origin = getSandboxApiOrigin(baseURL);
  await page.route(`${origin}/api/**`, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") {
      await route.fallback();
      return;
    }
    const url = new URL(request.url());
    let body: unknown;
    const handled = identityPageApi.handleIdentityPageRead(
      url.pathname,
      url,
      null,
      (_res, payload) => {
        body = payload;
        return true;
      }
    );
    if (!handled) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      headers: {
        "access-control-allow-origin": new URL(baseURL!).origin,
        "access-control-allow-credentials": "true",
        ...(display
          ? {
              "access-control-expose-headers": "X-6529-Display",
              "X-6529-Display": display(),
            }
          : {}),
      },
      json: transform ? transform(url, body) : body,
    });
  });
}

/** Fails with the console errors when the page shows its error screen. */
async function expectNoErrorScreen(page: Page, consoleErrors: string[]) {
  const crashed = await page
    .getByText("Welcome to the 6529 Page of Doom")
    .isVisible()
    .catch(() => false);
  if (crashed) {
    writeIndex(
      `  error screen at ${page.url()}: ${consoleErrors.join(" || ")}`
    );
  }
  expect(crashed, consoleErrors.join(" || ")).toBe(false);
}

/** The parts of the page this change adds. */
const ADDED =
  "[data-identity-tab],[data-identity-header-ring],[data-identity-needs-you],[data-identity-coming],[data-chain-since],[data-identity-made],[data-wallet-chain],[data-raters],[data-tdh-day],[data-header-website],[data-runs-validators],[data-wallet-rules]";

async function settle(page: Page) {
  await page.waitForLoadState("load");
  await expect(
    page.getByRole("main").locator("[data-identity-coming]")
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("Reading the 6529 Network")).toHaveCount(0, {
    timeout: 30_000,
  });
  // Let images and fonts finish before the pictures.
  await page
    .waitForLoadState("networkidle", { timeout: 10_000 })
    .catch(() => {});
}

/**
 * Holds the chain's identity read (by wallet) until released. Registered
 * after the gateway's route, so it runs first and then hands each held
 * request on to it.
 */
async function holdIdentityRead(page: Page) {
  let markArrived: () => void = () => {};
  const arrived = new Promise<void>((resolve) => {
    markArrived = resolve;
  });
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `${fixture.gateway}/v1/identities/by-wallet/**`,
    async (route) => {
      if (route.request().method() !== "OPTIONS") {
        markArrived();
        await released;
      }
      await route.fallback().catch(() => {});
    }
  );
  return { arrived, release };
}

/**
 * The TDH stats item's and the ring caption's boxes in page px, to a tenth,
 * and how far the page runs past the window's right edge.
 */
async function roomBoxes(page: Page) {
  return page.evaluate(() => {
    const boxOf = (selector: string) => {
      const element = document.querySelector(`main ${selector}`);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const tenth = (n: number) => Math.round(n * 10) / 10;
      return {
        x: tenth(rect.x + window.scrollX),
        y: tenth(rect.y + window.scrollY),
        w: tenth(rect.width),
        h: tenth(rect.height),
      };
    };
    return {
      tdh: boxOf("[data-tdh-day]"),
      caption: boxOf("[data-identity-header-ring] figcaption"),
      overflow:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    };
  });
}

function writeIndex(line: string) {
  fs.mkdirSync(RENDER_DIR, { recursive: true });
  fs.appendFileSync(path.join(RENDER_DIR, "INDEX.txt"), `${line}\n`);
}

for (const width of WIDTHS) {
  test.describe(`at ${width.name}`, () => {
    test.use({
      viewport: width.viewport,
      isMobile: width.mobile,
      hasTouch: width.mobile,
      deviceScaleFactor: 1,
    });

    for (const scenario of SCENARIOS) {
      test(`${scenario.name}: every tab`, async ({
        page,
        context,
        baseURL,
      }) => {
        test.setTimeout(30 * 60_000);
        const consoleErrors: string[] = [];
        const outsideHosts = new Set<string>();
        const unknownGatewayPaths: string[] = [];
        const tabFailures: string[] = [];
        // With the gateway, or only its control read, down, its failed
        // reads are the state shown; the chain answers a read that finds
        // nothing with a 404.
        const isExpected = (text: string) =>
          isSandboxNoise(text) ||
          /^gateway: .*status of 404/.test(text) ||
          (scenario.gateway === "down" && /status of 503/.test(text)) ||
          (scenario.gateway === "control-down" &&
            /^gateway: .*status of 503/.test(text));
        page.on("console", (message) => {
          if (message.type() === "error") {
            const fromGateway = message
              .location()
              .url.startsWith(fixture.gateway);
            consoleErrors.push(
              `${fromGateway ? "gateway: " : ""}${message.text().slice(0, 1500)}`
            );
          }
        });
        page.on("pageerror", (error) => {
          consoleErrors.push(
            `page error: ${error.message.replaceAll("\n", " ").slice(0, 3000)}`
          );
        });
        await page.route("**/*", async (route) => {
          const host = new URL(route.request().url()).hostname;
          if (LOCAL_HOSTS.has(host)) {
            await route.fallback();
            return;
          }
          outsideHosts.add(host);
          await route.abort("blockedbyclient");
        });
        await routeIdentityPageApi(page, baseURL);
        await routeIdentityPageGateway(
          page,
          unknownGatewayPaths,
          scenario.gateway
        );
        await hideNextDevOverlay(context);
        if (scenario.session) {
          await seedSession(context, scenario.session);
        } else {
          await seedSignedOut(context);
        }

        const headerReads = documentReadsOf(page, scenario.gateway);
        await page.goto(`/${scenario.handle}`, { timeout: 240_000 });
        // The header is checked once the browser's own reads are in.
        await headerReads;
        await settle(page);
        await expectNoErrorScreen(page, consoleErrors);
        expect(await page.evaluate(() => window.innerWidth)).toBe(
          width.viewport.width
        );

        const tabs = page
          .getByRole("navigation", { name: "Identity sections" })
          .getByRole("link");
        const hrefs = [
          ...new Set(
            (
              await tabs.evaluateAll((links) =>
                links.map((link) => link.getAttribute("href") ?? "")
              )
            ).filter(Boolean)
          ),
        ];
        const tabNames = await tabs.evaluateAll((links) =>
          links.map((link) => link.textContent?.trim() ?? "")
        );
        writeIndex(
          `# ${scenario.name} at ${width.name}: tabs ${tabNames.join(", ")}`
        );
        // Validators shows on every identity's page, for every visitor.
        expect(hrefs.some((href) => href.endsWith("/validators"))).toBe(true);
        // The identity page has no xTDH tab.
        expect(hrefs.some((href) => href.endsWith("/xtdh"))).toBe(false);
        const tabsShown = scenario.tabs ?? (ONLY_TABS ? [...ONLY_TABS] : null);

        try {
          for (const href of hrefs) {
            const tab =
              href.split("?")[0]!.split("/").filter(Boolean)[1] ?? "identity";
            if (tabsShown && !tabsShown.includes(tab)) {
              continue;
            }
            await test
              .step(tab, async () => {
                if (page.url() !== new URL(href, baseURL).toString()) {
                  await page.goto(href, { timeout: 240_000 });
                  await settle(page);
                  await expectNoErrorScreen(page, consoleErrors);
                }
                // The profile header shows no xTDH figure. It is there
                // first, so a missing header can't pass the check.
                const header = page
                  .getByRole("main")
                  .last()
                  .locator('section[aria-labelledby="profile-heading"]');
                await expect(header).toHaveCount(1);
                await expect(header).not.toContainText("xTDH");
                const validators = scenario.validators ?? {
                  wallets: 1,
                  count: "2",
                };
                const readsChain =
                  scenario.gateway !== "down" &&
                  scenario.gateway !== "not-on-chain";
                // The failed control read shows once its retries are done.
                if (scenario.gateway === "control-down" && tab === "wallets") {
                  await expect(
                    page.getByText(
                      "This page couldn't read who approves changes to your wallets, so you can't add a wallet or leave yet. It asks again in a moment."
                    )
                  ).toBeVisible({ timeout: 30_000 });
                }
                if (scenario.gateway === "control-down" && tab === "control") {
                  await expect(
                    page.getByText("Couldn't read the 6529 Network.")
                  ).toBeVisible({ timeout: 30_000 });
                }
                if (tab === "wallets") {
                  await expect(
                    page.getByRole("main").locator("[data-wallet-shortcuts]")
                  ).toHaveCount(scenario.own && SWITCHES_ON ? 1 : 0);
                  // Each identity has one wallet that runs validators.
                  if (readsChain) {
                    await expect(
                      page.getByRole("main").locator("[data-runs-validators]")
                    ).toHaveCount(validators.wallets);
                  }
                  if (scenario.own && scenario.gateway === "control-down") {
                    // The one line under the wallets says adding waits:
                    // Add a wallet shows no empty heading below it.
                    await expect(
                      page.getByRole("heading", {
                        name: "Add a wallet",
                        level: 3,
                      })
                    ).toHaveCount(0);
                  } else if (scenario.own) {
                    // Signed in with the primary: the identity's own
                    // actions are here.
                    await expect(
                      page.getByText("Add a wallet", { exact: true }).first()
                    ).toBeVisible();
                  }
                }
                if (
                  scenario.gateway === "profile-document" ||
                  scenario.gateway === "imported-document"
                ) {
                  await expectHeaderContent(
                    page,
                    scenario.gateway === "profile-document"
                      ? IDENTITY_PAGE_DOCUMENT
                      : SITE_VALUES
                  );
                }
                if (tab === "validators" && readsChain) {
                  await expect(
                    page.getByRole("main").locator("[data-validator-count]")
                  ).toHaveAttribute("data-validator-count", validators.count);
                }
                await expect(
                  page.getByRole("main").locator("[data-identity-needs-you]")
                ).toHaveCount((scenario.needsYou ?? scenario.own) ? 1 : 0, {
                  // A failed read shows once its retries are over.
                  timeout: 30_000,
                });

                // The page draws no validator mark of its own: the header's
                // validator date comes from the profile.
                await expect(
                  page.getByRole("main").locator("[data-validator-mark]")
                ).toHaveCount(0);
                // The earliest record 6529.io has for the identity stays
                // the same whatever the gateway answers.
                const validatorSince =
                  scenario.handle === north.handle
                    ? "Validator on record since Nov 20, 2026"
                    : "Validator on record since Nov 18, 2026";
                await expect(
                  page
                    .getByRole("main")
                    .getByText(validatorSince, { exact: true })
                    .filter({ visible: true })
                ).toHaveCount(1);

                const small = await smallText(page, ADDED);
                const pageSmall = await smallText(
                  page,
                  "main[data-profile-shell]"
                );
                if (tab === "wallets" && scenario.own && readsChain) {
                  // The primary's card open on its daily limit and
                  // recovery. The card's own labels are 6529.io's, so only
                  // the added rules are measured.
                  await page
                    .getByRole("main")
                    .locator(
                      `button[aria-controls="consolidated-address-panel-${north.primary}"]`
                    )
                    .first()
                    .click();
                  const rules = page
                    .getByRole("main")
                    .locator(`[data-wallet-rules="${north.primary}"]`);
                  await expect(rules).toBeVisible();
                  small.push(...(await smallText(page, "[data-wallet-rules]")));
                }
                await expectNoHorizontalOverflow(page);
                const base = `${scenario.name}-${width.name}-${tab}`;
                fs.mkdirSync(RENDER_DIR, { recursive: true });
                await page.screenshot({
                  path: path.join(RENDER_DIR, `${base}-full.png`),
                  fullPage: true,
                  animations: "disabled",
                });
                await page.screenshot({
                  path: path.join(RENDER_DIR, `${base}-first.png`),
                  animations: "disabled",
                });
                writeIndex(
                  [
                    `${base}-full.png ${base}-first.png`,
                    `url=${href}`,
                    `console_errors=${consoleErrors.filter((error) => !isExpected(error)).length}`,
                    `outside_hosts=${outsideHosts.size}`,
                    `added_text_under_12px=${small.length}`,
                    ...small.map((entry) => `  added ${entry}`),
                    `page_text_under_12px=${pageSmall.length}`,
                    ...pageSmall.map((entry) => `  page ${entry}`),
                  ].join(" | ")
                );
                expect
                  .soft(small, `added text under 12 px on ${base}`)
                  .toEqual([]);
              })
              .catch((error: unknown) => {
                tabFailures.push(`${tab}: ${String(error).slice(0, 600)}`);
                writeIndex(`  failed ${tab}: ${String(error).slice(0, 600)}`);
              });
          }
        } finally {
          writeIndex(
            `# ${scenario.name} at ${width.name}: console errors ${
              consoleErrors.length
            }; outside hosts ${[...outsideHosts].join(", ") || "none"}; gateway paths without a fixture answer ${
              unknownGatewayPaths.length
                ? [...new Set(unknownGatewayPaths)].join(", ")
                : "none"
            }`
          );
          for (const error of new Set(consoleErrors)) {
            writeIndex(
              `  console${isExpected(error) ? " (sandbox)" : ""}: ${error.replaceAll("\n", " ")}`
            );
          }
        }
        expect.soft(tabFailures, "tabs that failed").toEqual([]);
        expect
          .soft(
            consoleErrors.filter((error) => !isExpected(error)),
            "console errors"
          )
          .toEqual([]);
        expect
          .soft(
            [...outsideHosts].filter((host) => !WALLET_LIBRARY_HOSTS.has(host)),
            "requests to outside hosts other than the wallet library's"
          )
          .toEqual([]);
      });
    }

    test("northlight-own: the TDH item and the ring's caption keep their boxes when the chain answers", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(10 * 60_000);
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => {
        pageErrors.push(error.message.slice(0, 500));
      });
      await page.route("**/*", async (route) => {
        if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname)) {
          await route.fallback();
          return;
        }
        await route.abort("blockedbyclient");
      });
      await routeIdentityPageApi(page, baseURL);
      await routeIdentityPageGateway(page, [], "fixture");
      const hold = await holdIdentityRead(page);
      await hideNextDevOverlay(context);
      await seedSession(context, north.primary);

      await page.goto(`/${north.handle}`, { timeout: 240_000 });
      await page.waitForLoadState("load");
      // The page has hydrated and asked the chain: the read is out.
      await hold.arrived;

      const caption = page
        .getByRole("main")
        .locator("[data-identity-header-ring] figcaption");
      const shownCaption = page
        .getByRole("main")
        .locator(
          "[data-identity-header-ring] figcaption > span:not([data-ring-caption-room])"
        );
      const tdhItem = page.getByRole("main").locator("[data-tdh-day]");
      const tdhChange = page
        .getByRole("main")
        .locator("[data-tdh-day] [data-tdh-day-change]");
      // Held: no validator count and no TDH day yet, with their rooms.
      await expect(shownCaption).toHaveCount(1);
      await expect(shownCaption).not.toHaveText(/validator/);
      await expect(tdhChange).toHaveText(/^\+[\d,]+$/);
      await expect(
        page
          .getByRole("main")
          .locator("[data-identity-header-ring] [data-ring-caption-room]")
      ).toHaveCount(1);
      await expect(
        page.getByRole("main").locator("[data-tdh-day] [data-tdh-day-room]")
      ).toHaveCount(1);
      // The rooms stay out of the accessibility tree: the caption's room
      // has a validator count and the TDH item's room has weekday names.
      // The template's text matches the caption's one text node exactly,
      // no-break spaces read as spaces, so a room's words in that node
      // fail it. The snapshot's text also shows no validator words
      // anywhere in the caption, and no weekday in the TDH item.
      await expect(caption).toMatchAriaSnapshot(`
        - text: "Level 134 · 3 wallets"
      `);
      const captionTree = await caption.ariaSnapshot();
      const tdhTree = await tdhItem.ariaSnapshot();
      expect(captionTree).not.toMatch(/validator/);
      expect(tdhTree).toMatch(/collected TDH/);
      expect(tdhTree).not.toMatch(/\b(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)/);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const held = await roomBoxes(page);

      hold.release();
      await expect(shownCaption).toHaveText(/\s2\s+validators$/, {
        timeout: 30_000,
      });
      await expect(tdhChange).toHaveText(/ on /, { timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const answered = await roomBoxes(page);
      writeIndex(
        [
          `# northlight-own rooms at ${width.name}`,
          `held ${JSON.stringify(held)}`,
          `answered ${JSON.stringify(answered)}`,
          `caption tree ${JSON.stringify(captionTree)}`,
          `TDH tree ${JSON.stringify(tdhTree)}`,
        ].join(" | ")
      );

      expect(held.tdh).not.toBeNull();
      expect(held.caption).not.toBeNull();
      expect.soft(answered.tdh, "the TDH item keeps its box").toEqual(held.tdh);
      expect
        .soft(answered.caption, "the ring's caption keeps its box")
        .toEqual(held.caption);
      // The page can measure narrower than its window (-30 px at 1440),
      // never wider.
      expect.soft(held.overflow, "no overflow, held").toBeLessThanOrEqual(0);
      expect
        .soft(answered.overflow, "no overflow, answered")
        .toBeLessThanOrEqual(0);
      expect(pageErrors).toEqual([]);
    });
  });
}

test.describe("at 320", () => {
  test.use({
    viewport: { width: 320, height: 720 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });

  /**
   * Opens northlight's page signed out, with the gateway in `state` and
   * `wallets` beads in the ring's row, and gives the ring's figure, the
   * boxes of its figure, row and caption, and the row's drawn size.
   */
  async function openRing(
    page: Page,
    context: BrowserContext,
    baseURL: string | undefined,
    state: GatewayState,
    wallets: number
  ) {
    await page.route("**/*", async (route) => {
      if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname)) {
        await route.fallback();
        return;
      }
      await route.abort("blockedbyclient");
    });
    await routeIdentityPageApi(page, baseURL);
    await routeIdentityPageGateway(page, [], state);
    await hideNextDevOverlay(context);
    await seedSignedOut(context);

    await page.goto(`/${north.handle}`, { timeout: 240_000 });
    await settle(page);
    const figure = page
      .getByRole("main")
      .locator("[data-identity-header-ring] [data-identity-ring-figure]");
    const row = page
      .getByRole("main")
      .locator('[data-identity-header-ring] [data-identity-ring="row"]');
    await expect(
      page
        .getByRole("main")
        .locator(
          '[data-identity-header-ring] [data-identity-ring="row"] g[data-wallet]'
        )
    ).toHaveCount(wallets);
    const [figureBox, rowBox, captionBox, viewBox] = await Promise.all([
      figure.boundingBox(),
      row.boundingBox(),
      page
        .getByRole("main")
        .locator("[data-identity-header-ring] figcaption")
        .boundingBox(),
      row.getAttribute("viewBox"),
    ]);
    if (!figureBox || !rowBox || !captionBox || !viewBox) {
      throw new Error("Missing the ring's figure, row or caption");
    }
    const [, , drawnWidth, drawnHeight] = viewBox.split(" ").map(Number);
    return {
      figure,
      figureBox,
      rowBox,
      captionBox,
      drawnWidth: drawnWidth!,
      drawnHeight: drawnHeight!,
    };
  }

  test("eight wallets: the ring's row shrinks to fit and its caption goes under it", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(10 * 60_000);
    const { figure, figureBox, rowBox, captionBox, drawnWidth, drawnHeight } =
      await openRing(page, context, baseURL, "eight-wallets", 8);
    // The row is drawn wider than the figure, so it shrinks to the figure's
    // width and keeps its shape.
    expect(drawnWidth).toBeGreaterThan(figureBox.width);
    expect(rowBox.x).toBeGreaterThanOrEqual(figureBox.x - 0.5);
    expect(rowBox.x + rowBox.width).toBeLessThanOrEqual(
      figureBox.x + figureBox.width + 0.5
    );
    expect(rowBox.height / rowBox.width).toBeCloseTo(
      drawnHeight / drawnWidth,
      2
    );
    // The caption takes the next line, as wide as the figure.
    expect(captionBox.y).toBeGreaterThanOrEqual(rowBox.y + rowBox.height);
    expect(Math.abs(captionBox.width - figureBox.width)).toBeLessThanOrEqual(
      0.5
    );
    await expectNoHorizontalOverflow(page);
    fs.mkdirSync(RENDER_DIR, { recursive: true });
    await figure.screenshot({
      path: path.join(RENDER_DIR, "ring-eight-wallets-320.png"),
      animations: "disabled",
    });
    writeIndex(
      `ring-eight-wallets-320.png | figure ${figureBox.width} wide | row ${rowBox.width} x ${rowBox.height} | caption at y ${captionBox.y - figureBox.y}`
    );
  });

  test("one wallet: the caption sits beside the ring's row", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(10 * 60_000);
    const { figure, figureBox, rowBox, captionBox, drawnWidth } =
      await openRing(page, context, baseURL, "one-wallet", 1);
    // The row has its room, so it keeps its drawn width.
    expect(Math.abs(rowBox.width - drawnWidth)).toBeLessThanOrEqual(0.5);
    // The caption starts right of the row, on its line, inside the figure.
    expect(captionBox.x).toBeGreaterThanOrEqual(rowBox.x + rowBox.width);
    expect(captionBox.y).toBeLessThan(rowBox.y + rowBox.height);
    expect(captionBox.y + captionBox.height).toBeGreaterThan(rowBox.y);
    expect(captionBox.x + captionBox.width).toBeLessThanOrEqual(
      figureBox.x + figureBox.width + 0.5
    );
    await expectNoHorizontalOverflow(page);
    fs.mkdirSync(RENDER_DIR, { recursive: true });
    await figure.screenshot({
      path: path.join(RENDER_DIR, "ring-one-wallet-320.png"),
      animations: "disabled",
    });
    writeIndex(
      `ring-one-wallet-320.png | figure ${figureBox.width} wide | row ${rowBox.width} x ${rowBox.height} | caption at x ${captionBox.x - figureBox.x}, ${captionBox.width} wide`
    );
  });
});

// A desktop browser 320 px wide, as the read-only deep-link checks run it:
// the site's side rail stays, so the header is narrower than the screen.
// There, beside a row of three wallets, the caption once had 39 px and its
// "4 validators" ran 26 px past the page.
test.describe("at 320 beside the side rail", () => {
  test.use({
    viewport: { width: 320, height: 844 },
    deviceScaleFactor: 1,
  });

  test("three wallets, the chain answering: the caption's words stay in the page", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(10 * 60_000);
    await page.route("**/*", async (route) => {
      if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname)) {
        await route.fallback();
        return;
      }
      await route.abort("blockedbyclient");
    });
    await routeIdentityPageApi(page, baseURL);
    await routeIdentityPageGateway(page, []);
    await hideNextDevOverlay(context);
    await seedSignedOut(context);

    await page.goto(`/${north.handle}`, { timeout: 240_000 });
    await settle(page);
    const figure = page
      .getByRole("main")
      .locator("[data-identity-header-ring] [data-identity-ring-figure]");
    const caption = page
      .getByRole("main")
      .locator("[data-identity-header-ring] figcaption");
    // The chain has answered: the validator count, the TDH day and the
    // "On the chain since" line are in the header.
    await expect(caption).toContainText("validator");
    await expect(
      page.getByRole("main").locator("[data-chain-since]")
    ).toBeVisible();
    await expect(
      page.getByRole("main").locator("[data-tdh-day]")
    ).toBeVisible();
    await expect(
      page
        .getByRole("main")
        .locator('[data-identity-header-ring] [data-identity-ring="row"]')
    ).toBeVisible();

    await expectNoHorizontalOverflow(page);
    const layout = await caption.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const figureBox = node.parentElement!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node.firstElementChild!);
      const lineRights = [...range.getClientRects()].map((rect) => rect.right);
      return {
        captionRight: box.right,
        captionWidth: box.width,
        figureRight: figureBox.right,
        figureWidth: figureBox.width,
        textRight: Math.max(...lineRights),
        lines: new Set(
          [...range.getClientRects()].map((rect) => Math.round(rect.top))
        ).size,
      };
    });
    // Every line of the caption stays in its box, and the box in the figure.
    expect(layout.textRight).toBeLessThanOrEqual(layout.captionRight + 0.5);
    expect(layout.captionRight).toBeLessThanOrEqual(layout.figureRight + 0.5);
    fs.mkdirSync(RENDER_DIR, { recursive: true });
    await figure.screenshot({
      path: path.join(RENDER_DIR, "ring-three-wallets-320-rail.png"),
      animations: "disabled",
    });
    writeIndex(
      `ring-three-wallets-320-rail.png | figure ${layout.figureWidth} wide | caption ${layout.captionWidth} wide, ${layout.lines} lines`
    );
  });
});

test.describe("the page's first HTML", () => {
  // No script runs: the page is the server's HTML as it first arrives.
  test.use({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    javaScriptEnabled: false,
  });

  test("already has the holder's document: the server read it", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(10 * 60_000);
    const unknownPaths: string[] = [];
    // The page's server reads the gateway itself, at the gateway's address.
    const close = await serveIdentityPageGateway(
      "profile-document",
      unknownPaths
    );
    try {
      await page.route("**/*", async (route) => {
        if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname)) {
          await route.fallback();
          return;
        }
        await route.abort("blockedbyclient");
      });
      await routeIdentityPageApi(page, baseURL);
      // The checks read the HTML and the DOM, so they don't wait for the
      // page's stylesheets, which a dev server builds on first request.
      const response = await page.goto(`/${north.handle}`, {
        waitUntil: "domcontentloaded",
        timeout: 240_000,
      });
      const html = (await response?.text()) ?? "";
      fs.mkdirSync(RENDER_DIR, { recursive: true });
      fs.writeFileSync(
        path.join(RENDER_DIR, "server-document-1440-first.html"),
        html
      );
      // The header's About in the HTML is the document's, not 6529.io's.
      // With scripts disabled a streamed Suspense segment stays outside
      // the main landmark. Read the actual HTML nodes before hydration.
      const rendered = await page.evaluate(() => ({
        about: document.getElementById("profile-about")?.textContent,
        website: document
          .querySelector("a[data-header-website]")
          ?.getAttribute("href"),
      }));
      expect(rendered.about).toContain(IDENTITY_PAGE_DOCUMENT.about);
      expect(rendered.about).not.toContain(SITE_VALUES.about);
      expect(rendered.website).toBe(
        new URL(IDENTITY_PAGE_DOCUMENT.website).href
      );
      // The tags link previews read follow the page. The description is the
      // document's About; the site adds its domain after it. The document
      // names its picture as an https URL, which the page doesn't read, so
      // the page keeps 6529.io's picture and the card is the identity's own.
      const shownDescription = `${IDENTITY_PAGE_DOCUMENT.about} | ${new URL(baseURL ?? "http://localhost").hostname}`;
      const identityCard = new RegExp(
        `/api/og-metadata/profiles/${north.handle}$`
      );
      fs.writeFileSync(
        path.join(RENDER_DIR, "server-document-1440-head.html"),
        headOf(html)
      );
      for (const [attribute, name] of [
        ["name", "description"],
        ["property", "og:description"],
        ["name", "twitter:description"],
      ] as const) {
        expect(metaContent(html, attribute, name)).toBe(shownDescription);
      }
      expect(metaContent(html, "property", "og:image")).toMatch(identityCard);
      // On a cold read a browser gets the tags after </head>, streamed once
      // they are ready, so its whole first HTML is checked. The tags must be
      // in it, so the check below never passes with nothing to check.
      const markup = await page.evaluate(() => {
        const copy = document.documentElement.cloneNode(true) as HTMLElement;
        for (const script of copy.querySelectorAll("script")) script.remove();
        return copy.outerHTML;
      });
      expect(markup).toContain('property="og:description"');
      expect(markup).not.toContain(SITE_VALUES.about);

      // A link-preview bot gets the tags inside <head>: Next holds the
      // response for the bots in htmlLimitedBots until they are ready.
      const bot = await page.request.get(`/${north.handle}`, {
        headers: { "user-agent": PREVIEW_BOT_USER_AGENT },
        timeout: 240_000,
      });
      expect(bot.ok()).toBe(true);
      const botHead = headOf(await bot.text());
      fs.writeFileSync(
        path.join(RENDER_DIR, "server-document-1440-bot-head.html"),
        botHead
      );
      expect(metaContent(botHead, "name", "description")).toBe(
        shownDescription
      );
      expect(metaContent(botHead, "property", "og:description")).toBe(
        shownDescription
      );
      expect(metaContent(botHead, "name", "twitter:description")).toBe(
        shownDescription
      );
      expect(metaContent(botHead, "property", "og:image")).toMatch(
        identityCard
      );
      expect(metaContent(botHead, "name", "twitter:image")).toMatch(
        identityCard
      );
      expect(metaContent(botHead, "name", "twitter:card")).toBe(
        "summary_large_image"
      );
      expect(botHead).not.toContain(SITE_VALUES.about);
      // The checks are the evidence, so their line is written before the
      // picture, which can still time out on the stylesheets.
      writeIndex(
        `server-document-1440-first.html server-document-1440-head.html server-document-1440-bot-head.html | url=/${north.handle} | script off | About from the document in the first HTML and in the description tags; the identity's card as og:image, as the page keeps 6529.io's picture | a link-preview bot (${PREVIEW_BOT_USER_AGENT}) gets the tags inside <head> | gateway paths without a fixture answer ${unknownPaths.join(", ") || "none"}`
      );
      // The picture does need the stylesheets.
      await page.waitForLoadState("load", { timeout: 240_000 });
      await page.screenshot({
        path: path.join(RENDER_DIR, "server-document-1440-first.png"),
        animations: "disabled",
      });
      writeIndex(
        `server-document-1440-first.png | url=/${north.handle} | script off | the first HTML as drawn once its stylesheets load`
      );
    } finally {
      await close();
    }
  });
});

const blockReadGate = () => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { ready, release };
};

async function checkReopenedActivity(
  page: Page,
  baseURL: string | undefined,
  replace: (root: string, delta: number) => void
) {
  const tabs = page.getByRole("navigation", { name: "Identity sections" });
  const brain = tabs.getByRole("link", { name: "Brain", exact: true });
  const identity = tabs.getByRole("link", { name: "Identity", exact: true });
  const card = page.getByTestId("brain-activity-card");
  const header = page
    .getByRole("main")
    .last()
    .locator('section[aria-labelledby="profile-heading"]');
  const origin = getSandboxApiOrigin(baseURL);
  const url = `${origin}/api/identities/${north.handle}/activity`;
  const late = blockReadGate();
  const resume = blockReadGate();
  const reads: number[] = [];
  const writes: string[] = [];
  page.on("request", (request) => {
    if (
      request.url().startsWith(fixture.gateway + "/") &&
      !["GET", "OPTIONS"].includes(request.method())
    )
      writes.push(request.method());
  });
  let count = 9;
  await page.route(url, async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const snapshot = count;
    reads.push(snapshot);
    if (reads.length === 1) await late.ready;
    await route.fulfill({
      headers: {
        "access-control-allow-origin": new URL(baseURL!).origin,
        "access-control-allow-credentials": "true",
      },
      json: { last_date: "01.12.2026", date_samples: [snapshot] },
    });
  });
  try {
    replace("dd", 125);
    await expect(header).toContainText("4,952,632", { timeout: 10000 });
    await brain.click();
    await expect(card).toBeVisible({ timeout: 60000 });
    await expect.poll(() => reads).toEqual([9]);
    await identity.click();
    await expect(card).toHaveCount(0, { timeout: 60000 });

    // The active header sees a same-height replacement before the original
    // activity GET finishes. Hold later samples to prove a real cache hit.
    count = 0;
    replace("ee", 0);
    await expect(header).toContainText("4,952,507", { timeout: 10000 });
    // Observe another sample while only the sibling view is mounted.
    const settled = await page.waitForResponse(
      (response) =>
        response.url() === fixture.gateway + "/v1/status" &&
        response.request().method() === "GET" &&
        response.status() === 200,
      { timeout: 10000 }
    );
    await settled.finished();
    await page.route(fixture.gateway + "/v1/status", async (route) => {
      await resume.ready;
      await route.fallback();
    });
    const prior = page.waitForResponse(
      (response) => response.url() === url && response.status() === 200
    );
    late.release();
    await (await prior).finished();
    await brain.click();
    await expect(card).toContainText("9 public posts");
    expect(reads).toEqual([9]);
    resume.release();
    await expect(card).toContainText("No activity in last 12 months.", {
      timeout: 10000,
    });
    expect(reads).toEqual([9, 0]);
    count = 7;
    replace("ff", 125);
    await expect(header).toContainText("4,952,632", { timeout: 10000 });
    await expect(card).toContainText("7 public posts", { timeout: 10000 });
    expect(reads).toEqual([9, 0, 7]);
    expect(writes).toEqual([]);
  } finally {
    late.release();
    resume.release();
  }
}

for (const viewer of ["recipient", "visitor"]) {
  test(`canonical block updates the open profile for a ${viewer}`, async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.route("**/*", (route) =>
      LOCAL_HOSTS.has(new URL(route.request().url()).hostname)
        ? route.fallback()
        : route.abort("blockedbyclient")
    );
    let root = "aa";
    let delta = 0;
    let samples = 0;
    await routeIdentityPageApi(
      page,
      baseURL,
      (url, payload) => {
        if (
          !payload ||
          typeof payload !== "object" ||
          url.searchParams.get("direction") === "outgoing"
        )
          return payload;
        const body = payload as Record<string, unknown>;
        if (
          url.pathname.startsWith("/api/identities/") &&
          body["handle"] === north.handle
        )
          return { ...body, rep: 4952507 + delta, cic: 2818500 + delta };
        if (url.pathname.endsWith("/rep/overview"))
          return { ...body, total_rep: 4952507 + delta };
        if (url.pathname.endsWith("/cic/overview"))
          return { ...body, total_cic: 2818500 + delta };
        if (
          delta &&
          url.pathname.endsWith("/rep/categories") &&
          Array.isArray(body["data"])
        )
          return {
            ...body,
            data: [
              {
                category: "Block example",
                total_rep: delta,
                contributor_count: 1,
                authenticated_user_contribution: null,
                top_contributors: [],
              },
              ...body["data"],
            ],
          };
        return body;
      },
      () => (root === "cc" ? "finalized" : "completed")
    );
    await routeIdentityPageGateway(page, []);
    await page.route(fixture.gateway + "/v1/status", (route) => {
      samples++;
      return route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: {
          data: {
            ready: true,
            head: {
              network: fixture.networkId,
              height: 2411,
              root: "0x" + root.repeat(32),
            },
            finalized: { height: 2408 },
          },
        },
      });
    });
    await hideNextDevOverlay(context);
    if (viewer === "recipient") await seedSession(context, north.primary);
    else await seedSignedOut(context);
    await page.goto("/" + north.handle, { timeout: 240_000 });
    await settle(page);
    const header = page
      .getByRole("main")
      .last()
      .locator('section[aria-labelledby="profile-heading"]');
    await expect(header).toContainText("4,952,507");
    await expect.poll(() => samples, { timeout: 10000 }).toBeGreaterThan(0);
    const detail = page.getByRole("button", {
      name: "Open REP category Block example",
      exact: true,
    });
    await expect(detail).toHaveCount(0);
    for (const change of [
      { key: "bb", value: 125 },
      { key: "cc", value: 0 },
    ]) {
      const started = Date.now();
      root = change.key;
      delta = change.value;
      await expect(header).toContainText(delta ? "4,952,632" : "4,952,507", {
        timeout: 10000,
      });
      await expect(header).toContainText(delta ? "2,818,625" : "2,818,500");
      await expect(detail).toBeVisible({ visible: delta !== 0 });
      await expect(
        header.getByText(/through the last final block/)
      ).toBeVisible({ visible: delta === 0 });
      writeIndex(
        `canonical ${viewer} delta=${delta} visible in ${Date.now() - started}ms`
      );
      await page.screenshot({
        path: path.join(RENDER_DIR, `canonical-${viewer}-${delta}.png`),
      });
    }
    // This fixture's pending claim belongs to northlight alone.
    await expect(
      page.getByRole("main").locator("[data-identity-needs-you]")
    ).toHaveCount(viewer === "recipient" ? 1 : 0, { timeout: 30000 });
    if (viewer === "recipient") {
      await checkReopenedActivity(page, baseURL, (next, value) => {
        root = next;
        delta = value;
      });
    } else {
      await expect(
        page
          .getByRole("navigation", { name: "Identity sections" })
          .getByRole("link", { name: "Brain", exact: true })
      ).toHaveCount(0);
    }
  });
}
