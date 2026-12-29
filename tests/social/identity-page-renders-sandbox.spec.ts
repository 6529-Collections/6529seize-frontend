import fs from "node:fs";
import path from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import { routeAppKitHostedReads } from "../support/appKitHostedReads";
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
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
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
 * At each width, northlight's TDH item and network links are measured with
 * the chain's identity read held and then answered. Apart from those,
 * northlight’s wallet links at 320.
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
  const globeOffset = await website.evaluate((link) => {
    const globe = link.querySelector("svg")?.getBoundingClientRect();
    if (!globe) throw new Error("Missing profile website icon");
    const box = link.getBoundingClientRect();
    return globe.y + globe.height / 2 - (box.y + box.height / 2);
  });
  expect(globeOffset).toBeCloseTo(0, 0);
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
  { name: "768", viewport: { width: 768, height: 1024 }, mobile: true },
  { name: "640", viewport: { width: 640, height: 960 }, mobile: true },
  { name: "639", viewport: { width: 639, height: 960 }, mobile: true },
  { name: "390", viewport: { width: 390, height: 844 }, mobile: true },
  { name: "360", viewport: { width: 360, height: 780 }, mobile: true },
  { name: "320", viewport: { width: 320, height: 720 }, mobile: true },
] as const;
const WIDTH_NAMES = new Set(
  (process.env["IDENTITY_PAGE_RENDER_WIDTHS"] ?? "1440,390").split(",")
);
const WIDTHS = ALL_WIDTHS.filter((width) => WIDTH_NAMES.has(width.name));

async function seedSession(
  context: BrowserContext,
  wallet: string,
  profile: typeof north | typeof quiet = north
) {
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
    {
      address: wallet,
      jwt,
      profileId: profile.profileId,
      handle: profile.handle,
    }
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
  "[data-identity-tab],[data-profile-level],[data-identity-needs-you],[data-identity-coming],[data-chain-since],[data-identity-made],[data-wallet-chain],[data-raters],[data-tdh-day],[data-header-website],[data-runs-validators],[data-wallet-rules]";

async function settle(page: Page) {
  await page.waitForLoadState("load");
  await expect(page.getByRole("main").locator("#profile-heading")).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    page.getByRole("main").locator("[data-identity-coming]")
  ).toHaveCount(0);
  await expect(page.getByTestId("identity-move-notice")).toHaveCount(0);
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
 * The TDH stats item's and the network links’ boxes in page px, to a tenth,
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
      caption: boxOf("[data-network-links]"),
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

async function monitorProfilePage(
  page: Page,
  gateway: GatewayState | undefined
) {
  const consoleErrors: string[] = [];
  const outsideHosts = new Set<string>();
  // With the gateway, or only its control read, down, its failed
  // reads are the state shown; the chain answers a read that finds
  // nothing with a 404.
  const isExpected = (text: string) =>
    isSandboxNoise(text) ||
    /^gateway: .*status of 404/.test(text) ||
    (gateway === "down" && /status of 503/.test(text)) ||
    (gateway === "control-down" && /^gateway: .*status of 503/.test(text));
  page.on("console", (message) => {
    if (message.type() === "error") {
      const fromGateway = message.location().url.startsWith(fixture.gateway);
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

  function checkPage() {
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
  }
  return { consoleErrors, outsideHosts, isExpected, checkPage };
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
        const { consoleErrors, outsideHosts, isExpected, checkPage } =
          await monitorProfilePage(page, scenario.gateway);
        const unknownGatewayPaths: string[] = [];
        const tabFailures: string[] = [];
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
        if (
          scenario.name === "northlight-signed-out" ||
          scenario.name === "northlight-own"
        ) {
          if (width.mobile) {
            const stats = page
              .getByRole("main")
              .locator("[data-profile-stats]");
            const level = page
              .getByRole("main")
              .locator("[data-profile-level]");
            await expect(stats).toContainText("2,818,500 NIC");
            await expect(stats).toContainText("1,284 Followers");
            await expect(stats).toContainText("91,204,330 TDH");
            await expect(stats).toContainText("4,952,507 Rep");
            await expect(stats.locator("[data-tdh-day]")).toContainText(
              "+61,420 on Thu 10 Dec"
            );
            await expect(stats.locator('[data-raters="rep"]')).toContainText(
              "from 497 raters"
            );
            await expect(stats.locator('[data-raters="nic"]')).toContainText(
              "from 141 raters"
            );
            await expect(level).not.toContainText(/raters|61,420/);
            await expect(level).not.toContainText(/91,204,330|4,952,507/);
            await expect(level).toContainText("94.8% TDH");
            await expect(level).toContainText("5.2% Rep");
            await expect(
              stats.getByRole("button", { name: /following/i })
            ).toHaveCount(scenario.own ? 1 : 0);
            const statRows = await stats.evaluate((group) => {
              const items = group.querySelectorAll("a, button");
              return {
                width: group.clientWidth,
                tops: Array.from(items, (item) =>
                  Math.round(
                    item.firstElementChild!.getBoundingClientRect().top
                  )
                ),
              };
            });
            expect(statRows.tops).toHaveLength(scenario.own ? 5 : 4);
            expect(new Set(statRows.tops.slice(0, 3)).size).toBe(1);
            expect(new Set(statRows.tops.slice(3)).size).toBe(1);
            const singleRow = statRows.width >= (scenario.own ? 576 : 480);
            expect(new Set(statRows.tops).size).toBe(singleRow ? 1 : 2);
            await expect(
              stats.getByRole("link", { name: /collected TDH/ })
            ).toHaveAttribute("href", "/northlight/collected");
            await expect(
              stats.getByRole("link", { name: /Rep/ })
            ).toHaveAttribute("href", "/northlight");
            const [counts, chart] = await Promise.all([
              stats.boundingBox(),
              level.boundingBox(),
            ]);
            expect(chart!.y - counts!.y - counts!.height).toBeCloseTo(21, 0);
          } else {
            const items = page
              .getByRole("main")
              .locator("[data-profile-stats]")
              .locator(
                '[data-tdh-day], [data-raters], button[aria-label*="followers" i]'
              );
            await expect(items).toHaveCount(4);
            const boxes = await items.evaluateAll((cells) =>
              cells.map((cell) => {
                const { top, left, right } = cell.getBoundingClientRect();
                const action = cell.querySelector("a") ?? cell;
                const [value, label] = Array.from(action.children, (node) =>
                  node.getBoundingClientRect()
                );
                return {
                  top,
                  left,
                  right,
                  inline:
                    label!.left >= value!.right && label!.top < value!.bottom,
                  fits: cell.scrollWidth <= cell.clientWidth,
                };
              })
            );
            for (const box of boxes) {
              expect(box.inline).toBe(true);
              expect(box.fits).toBe(true);
            }
            const [tdh, rep, nic, followers] = boxes;
            for (const item of [rep!, nic!]) {
              expect(item.top).toBeCloseTo(tdh!.top, 0);
            }
            expect(rep!.left).toBeGreaterThanOrEqual(tdh!.right);
            expect(nic!.left).toBeGreaterThanOrEqual(rep!.right);
            expect(followers!.top).toBeGreaterThan(tdh!.top);
            expect(followers!.left).toBeCloseTo(tdh!.left, 0);
            const main = page.getByRole("main");
            const details = main.locator("[data-header-details]");
            const [bio, site, links, history] = await Promise.all([
              main.locator("#profile-about").boundingBox(),
              details.locator("a[data-header-website]").boundingBox(),
              details.locator("[data-network-links]").boundingBox(),
              details
                .getByText("Network history", { exact: true })
                .boundingBox(),
            ]);
            expect(site!.y).toBeGreaterThanOrEqual(bio!.y + bio!.height);
            expect(links!.x).toBeGreaterThanOrEqual(site!.x + site!.width);
            expect(history!.x).toBeGreaterThanOrEqual(links!.x + links!.width);
            const center = site!.y + site!.height / 2;
            for (const item of [links!, history!]) {
              expect(
                Math.abs(item.y + item.height / 2 - center)
              ).toBeLessThanOrEqual(2);
            }
            expect(tdh!.top).toBeGreaterThan(history!.y + history!.height);
            const following = main.getByRole("button", { name: /following/i });
            await expect(following).toHaveCount(scenario.own ? 1 : 0);
            if (scenario.own) {
              const box = await following.boundingBox();
              expect(box!.y).toBeCloseTo(followers!.top, 0);
              expect(box!.x).toBeCloseTo(rep!.left, 0);
            }
            await expect(main.locator("[data-profile-stats]")).toContainText(
              "4,952,507 Rep"
            );
            await expect(main.locator("[data-profile-level]")).toContainText(
              "5.2% Rep"
            );
          }
          const nav = page.getByRole("navigation", {
            name: "Identity sections",
          });
          const [headerBox, navBox] = await Promise.all([
            page
              .getByRole("main")
              .locator('section[aria-labelledby="profile-heading"]')
              .boundingBox(),
            nav.boundingBox(),
          ]);
          expect(
            navBox!.y - headerBox!.y - headerBox!.height
          ).toBeGreaterThanOrEqual(15);
        }
        if (
          scenario.name === "northlight-own" ||
          scenario.name === "quietharbor-seen-by-northlight"
        ) {
          const main = page.getByRole("main");
          await expect(main.locator("[data-profile-divider]")).toHaveCount(0);
          if (!width.mobile) {
            const [name, stats, level] = await Promise.all([
              main.locator("#profile-heading").boundingBox(),
              main.locator("[data-profile-stats]").boundingBox(),
              main.locator("[data-profile-level]").boundingBox(),
            ]);
            expect(stats!.x).toBeCloseTo(name!.x, 0);
            expect(stats!.x + stats!.width).toBeLessThan(level!.x);
            expect(level!.width).toBe(500);
            expect(level!.width).toBeLessThanOrEqual(stats!.width);
          }
        }
        if (scenario.name === "northlight-own") {
          const main = page.getByRole("main");
          await expect(
            main.getByRole("button", { name: "Edit your details", exact: true })
          ).toBeVisible();
          await expect(
            page.getByRole("main").locator("[data-profile-edit-trigger]")
          ).toHaveCount(0);
          const details = page
            .getByRole("main")
            .locator("[data-header-details]");
          const website = page
            .getByRole("main")
            .locator("[data-header-details]")
            .locator("a[data-header-website]");
          await expect(website).toBeVisible();
          const scale = page.getByRole("main").locator("[data-profile-level]");
          await expect(scale).toHaveCSS("border-top-width", "0px");
          await expect(scale.getByText("Level 134", { exact: true })).toHaveCSS(
            "font-size",
            width.mobile ? "18px" : "20px"
          );
          const [name, bio, row, level] = await Promise.all([
            page.getByRole("main").locator("#profile-heading").boundingBox(),
            page.getByRole("main").locator("#profile-about").boundingBox(),
            details.boundingBox(),
            scale.boundingBox(),
          ]);
          expect(bio!.y).toBeGreaterThanOrEqual(name!.y + name!.height);
          if (width.mobile) {
            expect(bio!.y).toBeGreaterThanOrEqual(row!.y + row!.height);
            expect(level!.y).toBeGreaterThanOrEqual(bio!.y + bio!.height);
          } else {
            expect(row!.y).toBeGreaterThanOrEqual(bio!.y + bio!.height);
            const edit = main.getByRole("link", {
              name: "Change your handle",
              exact: true,
            });
            await expect(edit).toHaveText("");
            expect((await edit.boundingBox())!.x).toBeGreaterThanOrEqual(
              name!.x + name!.width
            );
          }
          const coverage = main.getByRole("link", {
            name: "Subscriptions Covered",
            exact: true,
          });
          await expect(coverage).toHaveAttribute(
            "href",
            /\/subscriptions#profile-subscriptions-overview$/
          );
          const [status, avatar] = await Promise.all([
            coverage.boundingBox(),
            page
              .getByRole("main")
              .locator("[data-profile-avatar]")
              .boundingBox(),
          ]);
          expect(status!.x - avatar!.x - avatar!.width).toBeGreaterThanOrEqual(
            12
          );
          expect(status!.y).toBeLessThan(avatar!.y + avatar!.height);
          if (width.mobile) {
            const network = details.locator("[data-network-links]");
            await expect(
              network.getByRole("link", { name: "3 wallets" })
            ).toHaveAttribute("href", "/northlight/wallets");
            await expect(
              network.getByRole("link", { name: "2 validators" })
            ).toHaveAttribute("href", "/northlight/validators");
            const banner = await main
              .locator("[data-profile-banner]")
              .boundingBox();
            expect(status!.y - banner!.y - banner!.height).toBeCloseTo(8, 0);
            if (width.viewport.width < 640) {
              expect(banner!.height).toBe(112);
              expect(avatar!.height).toBe(89);
              expect(avatar!.y - banner!.y - banner!.height).toBeCloseTo(
                -55,
                0
              );
              expect(name!.y - avatar!.y - avatar!.height).toBeCloseTo(21, 0);
            }
            const handle = main.getByRole("link", {
              name: "Change your handle",
              exact: true,
            });
            await expect(handle).toHaveText("");
            await expect(handle).toHaveCSS("height", "44px");
          }
          expect(status!.x + status!.width).toBeLessThanOrEqual(
            width.viewport.width - 16
          );
          await expect(
            coverage.getByText("Covered", { exact: true })
          ).toBeVisible();
          const preferences = page.getByRole("link", {
            name: "Preferences",
            exact: true,
          });
          await expect(preferences).toHaveCount(1);
          await expect(preferences).toHaveAttribute(
            "href",
            "/preferences?from=profile"
          );
          const settings = await preferences.boundingBox();
          if (!width.mobile) {
            await expect(preferences).toHaveText("Preferences");
            expect(settings!.height).toBe(status!.height);
            expect(settings!.x).toBeGreaterThan(status!.x + status!.width);
            expect(settings!.y).toBeCloseTo(status!.y, 0);
          } else {
            await expect(preferences).toHaveText("");
            expect(settings!.height).toBe(44);
            expect(settings!.width).toBe(44);
            expect(settings!.height).toBe(status!.height);
            expect(settings!.x - status!.x - status!.width).toBeCloseTo(8, 0);
            for (const property of [
              "background-color",
              "border-color",
              "border-radius",
            ]) {
              await expect(preferences).toHaveCSS(
                property,
                await coverage.evaluate(
                  (node, key) => getComputedStyle(node).getPropertyValue(key),
                  property
                )
              );
            }
            expect(settings!.y).toBeCloseTo(status!.y, 0);
            expect(settings!.x + settings!.width).toBeGreaterThan(
              width.viewport.width - 64
            );
          }
          const tooltip = page.getByRole("tooltip");
          if (width.mobile) {
            expect(status!.width).toBeGreaterThanOrEqual(44);
            expect(status!.height).toBeGreaterThanOrEqual(44);
            await expect(coverage).toHaveAccessibleDescription(
              "Covered · through The Memes #512, Dec 28, 2026"
            );
          } else {
            await coverage.hover();
            await expect(tooltip).toContainText(
              "Covered · through The Memes #512, Dec 28, 2026"
            );
            await expect(tooltip).toContainText("Manage");
            await expect(tooltip).toHaveCSS("opacity", "1");
            await page.keyboard.press("Escape");
            await expect(tooltip).toBeHidden();
            await page.mouse.move(1, 1);
            await coverage.focus();
            await expect(coverage).toHaveAccessibleDescription(
              /Covered · through The Memes #512, Dec 28, 2026/
            );
            await coverage.blur();
            await expect(tooltip).toBeHidden();
          }
          const needsYou = page
            .getByRole("main")
            .locator("[data-identity-needs-you]");
          await expect(needsYou).toBeVisible({ timeout: 30_000 });
          await scale.getByRole("button", { name: "Compare levels" }).click();
          const comparison = page.getByRole("group", {
            name: "Compare levels",
          });
          await expect(comparison).toBeVisible();
          if (width.mobile) {
            const dialog = page.getByRole("dialog");
            await expect(dialog).toHaveCount(1);
            await dialog
              .getByRole("button", { name: "Close", exact: true })
              .click();
            await expect(dialog).toHaveCount(0);
          } else {
            const [panel, notice] = await Promise.all([
              comparison.boundingBox(),
              needsYou.boundingBox(),
            ]);
            expect(notice!.y - panel!.y - panel!.height).toBeGreaterThanOrEqual(
              16
            );
            await page.keyboard.press("Escape");
          }
          await expect(comparison).toBeHidden();

          if (width.mobile) {
            await main
              .getByRole("link", { name: "Subscriptions Covered", exact: true })
              .locator("svg")
              .tap();
          } else await coverage.click();
          await expect(page).toHaveURL(
            /\/northlight\/subscriptions#profile-subscriptions-overview$/,
            { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
          );
          const overviewTitle = page
            .getByRole("main")
            .locator("#profile-subscriptions-overview-title");
          await expect(overviewTitle).toBeInViewport();
          await expect(tooltip).toBeHidden();

          // Reusing the same URL after scrolling back up must still reveal the overview.
          await coverage.scrollIntoViewIfNeeded();
          if (width.mobile) await coverage.tap();
          else await coverage.press("Enter");
          await expect(overviewTitle).toBeFocused();
          await expect(overviewTitle).toBeInViewport();
          await expect(tooltip).toHaveCount(0);
          if (!width.mobile) {
            // Move off the link before scrolling it back under the pointer.
            await page.mouse.move(1, 1);
            await coverage.scrollIntoViewIfNeeded();
            await coverage.hover();
            await expect(tooltip).toContainText("Manage");
            await page.keyboard.press("Escape");
            await expect(tooltip).toBeHidden();
          }
          if (width.mobile) {
            const sheet = page.getByRole("dialog", {
              name: "Minting settings",
            });
            await expect(sheet).toHaveCount(0);
            await main.getByRole("button", { name: "Minting settings" }).tap();
            await expect(
              sheet.getByRole("heading", { name: "Minting settings" })
            ).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(sheet).toHaveCount(0);
          }
        }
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
                  .locator("[data-profile-shell]")
                  .locator('section[aria-labelledby="profile-heading"]');
                await expect(header).toHaveCount(1);
                await expect(header).not.toContainText("xTDH");
                const ticks = page
                  .getByRole("main")
                  .locator("[data-profile-shell]")
                  .locator('section[aria-labelledby="profile-heading"]')
                  .locator("[data-level-ruler] [data-level-tick] text")
                  .filter({ hasText: /\d/ });
                await expect(ticks.first()).toBeVisible();
                const overlap = await ticks.evaluateAll((nodes) => {
                  const boxes = nodes.map((node) =>
                    node.getBoundingClientRect()
                  );
                  return boxes.some(
                    (box, index) =>
                      box.height > 20 ||
                      boxes
                        .slice(index + 1)
                        .some(
                          (other) =>
                            Math.abs(box.top - other.top) < 1 &&
                            box.right > other.left
                        )
                  );
                });
                expect(
                  overlap,
                  "Level labels stay on one line and clear of nearby labels"
                ).toBe(false);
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
                  if (!scenario.own) {
                    await expect(
                      page.getByRole("textbox", {
                        name: "Wallet address",
                        exact: true,
                      })
                    ).toHaveCount(0);
                  }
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
                  } else if (scenario.own && !readsChain) {
                    // With no managed identity, the owner sees either a
                    // failed read or the option to create an identity.
                    const panel = page
                      .getByRole("main")
                      .locator('[data-identity-tab="wallets"]');
                    if (scenario.gateway === "down") {
                      const failure = page
                        .getByRole("main")
                        .locator('[data-identity-tab="wallets"]')
                        .locator('[data-own-tools-state="error"]');
                      await expect(failure.getByRole("alert")).toContainText(
                        "Couldn't reach the 6529 Network, so you can't change your identity here right now.",
                        { timeout: 30_000 }
                      );
                      await expect(
                        failure.getByRole("button", { name: "Try again" })
                      ).toBeVisible();
                    } else {
                      const line = page
                        .getByRole("main")
                        .locator('[data-identity-tab="wallets"]')
                        .locator("[data-manage-wallets-line]");
                      await expect(line).toContainText(
                        "northlight isn't on the 6529 Network yet, and this wallet isn't in any identity there."
                      );
                      await expect(
                        line.getByRole("link", { name: "Make a new identity" })
                      ).toHaveAttribute("href", "/network/identity");
                    }
                    await expect(
                      panel.getByText("Add a wallet", { exact: true })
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
                const history = page
                  .getByRole("main")
                  .getByText("Network history", { exact: true });
                await history.click();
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

                await history.click();
                const small = await smallText(page, ADDED);
                const pageSmall = await smallText(
                  page,
                  "main [data-profile-shell]"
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
        checkPage();
      });
    }

    test("level details use tooltips and chart tabs at every width", async ({
      page,
      context,
      baseURL,
      browserName,
    }) => {
      test.setTimeout(240_000);
      const { checkPage } = await monitorProfilePage(page, "fixture");
      await routeAppKitHostedReads(page);
      await routeIdentityPageApi(page, baseURL);
      await routeIdentityPageGateway(page, [], "fixture");
      await hideNextDevOverlay(context);
      await seedSignedOut(context);
      await page.goto(`/${north.handle}`, { timeout: 180_000 });
      await settle(page);
      const header = page.getByRole("main").locator("[data-profile-level]");
      const dialog = page.getByRole("dialog");
      const preview = header.getByRole("button", {
        name: "Select a level on the chart",
      });
      const gapText = "2,495,355 points to Level 135";
      const headerGap = header.getByText(gapText, { exact: true });
      await expect(headerGap).toHaveCSS("color", "rgb(147, 147, 159)");
      await expect(headerGap).toHaveCSS("font-weight", "400");
      const needed = headerGap.getByText("2,495,355", { exact: true });
      await expect(needed).toHaveCSS("color", "rgb(245, 245, 245)");
      await expect(needed).toHaveCSS("font-weight", "600");
      if (width.mobile) {
        await expect(header.getByRole("slider")).toHaveCount(0);
        await expect(header.locator("[data-score-split]")).toHaveCSS(
          "height",
          "5px"
        );
        await expect(header.locator("[data-score-split]")).toHaveCSS(
          "column-gap",
          "3px"
        );
        await expect(header).toContainText("96,156,837 TDH + Rep");
        await expect(
          header.getByText("Points per level", { exact: true })
        ).toBeVisible();
        await expect(header.locator("[data-level-ruler]")).toHaveCSS(
          "height",
          "148px"
        );
        const bounds = await header.evaluate((el) => {
          const bars = el.querySelectorAll("[data-level-ruler] svg > rect");
          const split = el.querySelector("[data-score-split]")!;
          const box = split.getBoundingClientRect();
          const first = el.children[0]!.getBoundingClientRect();
          const second = el.children[1]!.getBoundingClientRect();
          return [
            bars[0]!.getBoundingClientRect().left -
              second.left -
              (box.left - first.left),
            second.right -
              bars[bars.length - 1]!.getBoundingClientRect().right -
              (first.right - box.right),
          ];
        });
        for (const gap of bounds) expect(Math.abs(gap)).toBeLessThan(3);
        await header.getByRole("link", { name: "5.2% Rep" }).focus();
        await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
        const shortcut = header.getByRole("button", { name: "Compare levels" });
        await expect(shortcut).toBeFocused();
        await expect(shortcut).toBeInViewport({ ratio: 1 });
        await expect(preview).toBeInViewport({ ratio: 0.99 });
        await preview.tap();
        await expect(dialog).toHaveCount(1);
        await expect(dialog).toHaveAccessibleName("Level 134");
        await dialog
          .getByRole("heading", { name: "Level 134" })
          .tap({ trial: true });
        await expect(dialog).toContainText("+61,420 on Thu 10 Dec");
        await expect(dialog).toContainText("from 497 raters");
        await expect(dialog).toContainText("96,156,837 TDH + Rep");
        await expect(dialog.locator("[data-level-ruler]")).toHaveCSS(
          "height",
          "148px"
        );
      }
      const scale = width.mobile
        ? dialog.locator("[data-level-detail]")
        : header;
      const points = "1,298,960 of 3,794,315";
      const fullProgress = `Progress to Level 135 34.23% · ${points}`;
      const stepHint =
        "Height shows the cost of each step. Colors at Level 134 show TDH and Rep shares of the whole score.";
      const hint = `${stepHint} The white dot marks the selected level.`;
      const info = scale.getByRole("button", { name: "How to read the chart" });
      const tabs = scale.getByRole("tablist", { name: "Chart view" });
      const insight = "Each step takes about 4% more points";
      const comparison = page.getByRole("group", { name: "Compare levels" });
      const compare = scale.getByRole("button", { name: "Compare levels" });
      const next = scale.getByRole("button", { name: "Next chart level" });
      const [nextBox, compareBox] = await Promise.all([
        next.boundingBox(),
        compare.boundingBox(),
      ]);
      if (width.mobile) {
        expect(compareBox!.y).toBeGreaterThanOrEqual(
          nextBox!.y + nextBox!.height
        );
      } else {
        const heading = await scale
          .getByText("Level 134", { exact: true })
          .boundingBox();
        expect(
          Math.abs(
            compareBox!.y +
              compareBox!.height / 2 -
              heading!.y -
              heading!.height / 2
          )
        ).toBeLessThan(5);
        expect(compareBox!.y).toBeLessThan(nextBox!.y);
      }
      const progress = scale.getByRole("button", {
        name: "34.23% complete",
        exact: true,
      });
      const chart = scale.getByRole("slider");
      await expect(chart).toHaveAccessibleDescription(hint);
      const gap = scale.getByText(gapText, { exact: true });
      await expect(gap).toBeVisible();
      if (width.mobile) {
        await expect(gap).toHaveCSS("color", "rgb(147, 147, 159)");
        await expect(gap.getByText("2,495,355")).toHaveCSS(
          "font-weight",
          "600"
        );
      }
      await expect(
        scale.getByRole("button", {
          name: /Level 134 → 135.*\+3,794,315 points · 98,652,192 total/,
        })
      ).toBeVisible();
      await expect(progress).toBeVisible();
      await expect(info).toBeVisible();
      await expect(tabs).toBeVisible();
      const scaleBox = await scale.boundingBox();
      const rightEdge = scaleBox!.x + scaleBox!.width;
      const [gapBox, progressBox, infoBox, tabsBox] = await Promise.all([
        gap.boundingBox(),
        progress.boundingBox(),
        info.boundingBox(),
        tabs.boundingBox(),
      ]);
      expect(progressBox!.y + progressBox!.height / 2).toBeGreaterThanOrEqual(
        gapBox!.y + gapBox!.height / 2 - 1
      );
      if (width.mobile) {
        expect(infoBox!.x + infoBox!.width).toBeLessThanOrEqual(tabsBox!.x);
      } else {
        await expect(progress).toHaveCSS("font-size", "14px");
        expect(progressBox!.y).toBeCloseTo(gapBox!.y, 0);
        expect(tabsBox!.x + tabsBox!.width).toBeLessThanOrEqual(infoBox!.x);
        expect(progressBox!.x + progressBox!.width).toBeLessThan(tabsBox!.x);
        expect(progressBox!.y + progressBox!.height / 2).toBeCloseTo(
          tabsBox!.y + tabsBox!.height / 2,
          0
        );
      }
      expect(progressBox!.y + progressBox!.height).toBeLessThanOrEqual(
        (await chart.boundingBox())!.y
      );
      expect(compareBox!.x + compareBox!.width).toBeCloseTo(rightEdge, 0);
      await expect(scale.getByText(points)).toBeHidden();
      await expect(scale.getByText(fullProgress, { exact: true })).toBeHidden();
      await expect(scale.getByText(hint)).toBeHidden();
      const tooltip = page.getByRole("tooltip");
      await expect(tooltip).toBeHidden();
      if (width.mobile) await progress.tap();
      else await progress.hover();
      await expect(tooltip).toHaveText(fullProgress);
      await expect(tooltip).toHaveCSS("opacity", "1");
      await expect(progress).toHaveAccessibleDescription(fullProgress);
      const triggerBox = await progress.boundingBox();
      const tooltipBox = await tooltip.boundingBox();
      expect(tooltipBox!.y).toBeGreaterThanOrEqual(
        triggerBox!.y + triggerBox!.height
      );
      expect(tooltipBox!.x).toBeGreaterThanOrEqual(0);
      expect(tooltipBox!.x + tooltipBox!.width).toBeLessThanOrEqual(
        width.viewport.width
      );
      if (width.mobile) await gap.tap();
      else await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
      if (width.mobile) await info.tap();
      else await info.hover();
      await expect(tooltip).toHaveText(hint);
      await expect(tooltip).toHaveCSS("opacity", "1");
      await expect(info).toHaveAccessibleDescription(hint);
      const perLevel = tabs.getByRole("tab", { name: "Per level" });
      const total = tabs.getByRole("tab", { name: "Total" });
      await expect(perLevel).toHaveAttribute("aria-selected", "true");
      const selectedFill = await perLevel.evaluate(
        (tab) => getComputedStyle(tab).backgroundColor
      );
      await expect(total).not.toHaveCSS("background-color", selectedFill);
      if (width.mobile) {
        await total.tap();
        // Wait for the previous tooltip to close before reopening it on the same icon.
        await expect(tooltip).toBeHidden();
      } else await total.click();
      await expect(total).toHaveAttribute("aria-selected", "true");
      await expect(total).toHaveCSS("background-color", selectedFill);
      await expect(perLevel).not.toHaveCSS("background-color", selectedFill);
      const totalHint = "Height shows the total score required for each level.";
      await expect(
        scale.getByRole("tabpanel", { name: "Total" }).getByRole("slider")
      ).toHaveAccessibleDescription(
        /Height shows the total score required for each level/
      );
      if (width.mobile) await info.tap();
      else await info.focus();
      await expect(tooltip).toContainText(totalHint);
      await expect(tooltip).toContainText(
        "Level 134 shows the actual score of 96,156,837."
      );
      await expect(tooltip).toHaveCSS("opacity", "1");
      if (width.mobile)
        await dialog.getByRole("heading", { name: "Level 134" }).tap();
      else await page.keyboard.press("Escape");
      await expect(tooltip).toBeHidden();
      const reset = scale.getByRole("button", {
        name: "Reset chart for Level 134",
      });
      const [resetBox, compareWithReset] = await Promise.all([
        reset.boundingBox(),
        compare.boundingBox(),
      ]);
      expect(resetBox!.x + resetBox!.width).toBeCloseTo(rightEdge, 0);
      expect(compareWithReset!.x + compareWithReset!.width).toBeCloseTo(
        rightEdge,
        0
      );
      if (width.mobile) {
        expect(compareWithReset!.y).toBeGreaterThanOrEqual(
          resetBox!.y + resetBox!.height
        );
      } else {
        expect(compareWithReset!.y + compareWithReset!.height).toBeLessThan(
          resetBox!.y
        );
      }
      await reset.click();
      await expect(perLevel).toBeFocused();
      await expect(perLevel).toHaveAttribute("aria-selected", "true");
      await expect(chart).toHaveAccessibleDescription(hint);
      await page.keyboard.press("ArrowRight");
      await expect(total).toBeFocused();
      await expect(chart).toHaveAccessibleDescription(
        /Height shows the total score required for each level/
      );
      await page.keyboard.press("ArrowLeft");
      await expect(perLevel).toBeFocused();
      await expect(chart).toHaveAccessibleDescription(hint);

      await expect(scale.getByText(insight)).toBeHidden();
      await expect(tooltip).toBeHidden();
      await compare.click();
      const selectedStep = comparison.getByRole("button", {
        name: "Level 134 to 135 · +3,794,315",
        exact: true,
      });
      const picker = comparison.getByRole("slider");
      if (width.mobile) {
        await expect(dialog).toHaveCount(1);
        await expect(
          dialog.getByRole("heading", { name: "Compare levels" })
        ).toBeFocused();
        await expect(
          dialog.getByRole("button", { name: "Back", exact: true })
        ).toBeVisible();
      } else {
        await expect(
          scale.getByRole("button", { name: "Close comparison" })
        ).toBeVisible();
        await expect(picker).toBeFocused();
      }
      const costs = comparison.getByText("Points per level", { exact: true });
      const thresholds = comparison.getByText("Level thresholds", {
        exact: true,
      });
      await expect(costs).toBeVisible();
      await expect(thresholds).toBeVisible();
      const costsBox = await costs.boundingBox();
      const thresholdsBox = await thresholds.boundingBox();
      if (width.mobile) {
        expect(thresholdsBox!.y).toBeGreaterThan(
          costsBox!.y + costsBox!.height
        );
      } else {
        expect(thresholdsBox!.y).toBeCloseTo(costsBox!.y, 0);
        expect(thresholdsBox!.x).toBeGreaterThan(costsBox!.x + costsBox!.width);
        if (width.viewport.width >= 1100) {
          expect(thresholdsBox!.x).toBeCloseTo(scaleBox!.x, 0);
        }
      }
      await expect(comparison).toContainText("1,298,960 above this threshold");
      await expect(comparison).not.toContainText("96,156,837");
      await expect(comparison).toContainText("+3,648,379 from Level 133");
      const currentLevel = comparison.getByText(
        "Level 134 · 94,857,877 TDH + REP",
        { exact: true }
      );
      const difference = comparison.getByText("1,298,960", { exact: true });
      await expect(currentLevel).toHaveCSS(
        "font-size",
        width.mobile ? "18px" : "16px"
      );
      await expect(difference).toHaveCSS(
        "font-size",
        width.mobile ? "16px" : "14px"
      );
      await expect(currentLevel).toHaveCSS("font-weight", "600");
      await expect(difference).toHaveCSS("font-weight", "600");
      await expect(selectedStep).toHaveAttribute("aria-current", "step");
      const stepBar = selectedStep.locator('> [aria-hidden="true"]');
      await expect(stepBar).toHaveCSS("height", width.mobile ? "7px" : "3px");
      const currentBarColor = await stepBar.evaluate(
        (bar) => getComputedStyle(bar).backgroundColor
      );
      await expect(comparison).toHaveCSS("background-color", "rgb(19, 19, 22)");
      await expect(comparison).toHaveCSS("border-width", "0px");
      await page.mouse.move(1, 1);
      await expect(tooltip).toBeHidden();
      if (width.mobile) await selectedStep.tap();
      else await selectedStep.hover();
      await expect(tooltip).toContainText("133 → 134 → 135");
      await expect(tooltip).toContainText(insight);
      await expect(tooltip).toHaveCSS("opacity", "1");
      if (!width.mobile) await selectedStep.click();
      await expect(picker).toHaveValue("135");
      await expect(selectedStep).toHaveAttribute("aria-pressed", "true");
      await expect(stepBar).toHaveCSS("background-color", currentBarColor);
      await expect(comparison).toContainText("2,495,355 below this threshold");
      await expect(comparison).toContainText(
        "Level 135 · 98,652,192 TDH + REP"
      );
      await expect(comparison).toContainText("+3,794,315 from Level 134");
      await expect(selectedStep).not.toContainText("98,652,192");
      const help = comparison.getByText("How levels work");
      await expect(comparison.getByText(/Levels through 100/)).toBeVisible();
      const more = comparison.getByText(/Levels have no upper limit/);
      await expect(more).toBeHidden();
      await help.click();
      await expect(more).toBeVisible();
      await expect(tooltip).toBeHidden();
      await help.click();
      await comparison
        .getByRole("button", { name: "Back to Level 134" })
        .click();
      await expect(picker).toHaveValue("134");
      await expect(currentLevel).toBeVisible();
      await expectNoHorizontalOverflow(page);
      fs.mkdirSync(RENDER_DIR, { recursive: true });
      await (width.mobile ? page : comparison).screenshot({
        path: path.join(RENDER_DIR, `comparison-northlight-${width.name}.png`),
        animations: "disabled",
      });
      if (width.mobile) {
        await dialog.getByRole("button", { name: "Back", exact: true }).click();
        await expect(chart).toBeVisible();
        await expect(dialog).toHaveCount(1);
        await dialog
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(dialog).toHaveCount(0);
        await expect(preview).toBeFocused();
        await header.getByRole("button", { name: "Compare levels" }).click();
        await expect(dialog).toHaveAccessibleName("Compare levels");
        await dialog
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(dialog).toHaveCount(0);
        checkPage();
        return;
      }
      await page.keyboard.press("Escape");
      await expect(comparison).toBeHidden();
      await expect(compare).toBeFocused();
      await expect(scale.getByText(insight)).toBeHidden();
      await expect(tooltip).toBeHidden();
      await page.setViewportSize({ width: width.viewport.width, height: 320 });
      await compare.press("Enter");
      await expect(picker).toBeFocused();
      await expect(picker).toBeInViewport({ ratio: 1 });
      await page.keyboard.press("Escape");
      await expect(compare).toBeFocused();
      await progress.scrollIntoViewIfNeeded();
      await progress.focus();
      await expect(tooltip).toHaveText(fullProgress);
      await page.mouse.wheel(0, 200);
      await expect(tooltip).toBeHidden();
      checkPage();
    });

    test("sixteen wallets and a long identity name stay inside the header", async ({
      page,
      context,
      baseURL,
    }) => {
      test.setTimeout(240_000);
      await page.route("**/*", async (route) => {
        if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname))
          await route.fallback();
        else await route.abort("blockedbyclient");
      });
      await routeIdentityPageApi(page, baseURL);
      await routeIdentityPageGateway(page, [], "sixteen-wallets");
      await hideNextDevOverlay(context);
      await seedSignedOut(context);
      await page.goto(`/${north.handle}`, { timeout: 180_000 });
      await settle(page);
      const diagram = page.getByRole("main").locator("[data-profile-level]");
      await expect(diagram).toHaveCSS("overflow-wrap", "anywhere");
      const links = page.getByRole("main").locator("[data-network-links]");
      await expect(links).toContainText("16 wallets");
      await expect(
        diagram.getByText("Level 134", { exact: true })
      ).toBeVisible();
      // Exercise an unbroken name at the same font and in the same heading.
      await page
        .getByRole("main")
        .locator("#profile-heading span")
        .first()
        .evaluate((node) => {
          node.textContent = "northlight".repeat(6);
        });
      await page
        .getByRole("main")
        .locator("[data-header-website] span:last-child")
        .evaluate((node) => {
          node.textContent = "northlight.example/" + "x".repeat(40);
        });
      await expectNoHorizontalOverflow(page);
      const headingBox = await page
        .getByRole("main")
        .locator("#profile-heading")
        .boundingBox();
      const diagramBox = await diagram.boundingBox();
      if (!headingBox || !diagramBox)
        throw new Error("Missing header geometry");
      if (width.mobile)
        expect(headingBox.y + headingBox.height).toBeLessThanOrEqual(
          diagramBox.y
        );
      else
        expect(headingBox.x + headingBox.width).toBeLessThanOrEqual(
          diagramBox.x
        );
      fs.mkdirSync(RENDER_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(RENDER_DIR, `sixteen-${width.name}.png`),
        animations: "disabled",
      });
      if (!width.mobile) {
        const stats = page.getByRole("main").locator("[data-profile-stats]");
        for (const viewport of [1920, 1100, 1099]) {
          await page.setViewportSize({ width: viewport, height: 900 });
          const [figures, level] = await Promise.all([
            stats.boundingBox(),
            diagram.boundingBox(),
          ]);
          if (!figures || !level) throw new Error("Missing profile columns");
          if (viewport >= 1100) {
            expect(level.x - figures.x - figures.width).toBeCloseTo(34, 0);
            expect(level.width).toBe(500);
          } else {
            expect(level.y).toBeGreaterThanOrEqual(figures.y + figures.height);
            expect(level.width).toBeCloseTo(figures.width, 0);
          }
          await expectNoHorizontalOverflow(page);
        }
      }
      if (width.name === "768") {
        await page.evaluate(() => {
          document.documentElement.dir = "rtl";
        });
        const header = page.getByRole("main").locator("#profile-heading");
        await page
          .getByRole("main")
          .locator("#profile-heading")
          .locator("span")
          .first()
          .evaluate((node) => {
            node.textContent = "\u0645\u0631\u062d\u0628\u0627".repeat(14);
          });
        await expect(header).toHaveCSS("direction", "rtl");
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: path.join(RENDER_DIR, "sixteen-768-rtl.png"),
          animations: "disabled",
        });
      }
    });

    test("northlight-own: the TDH item and the network links keep their boxes when the chain answers", async ({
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

      const caption = page.getByRole("main").locator("[data-network-links]");
      const tdhItem = page.getByRole("main").locator("[data-tdh-day]");
      const tdhChange = page
        .getByRole("main")
        .locator("[data-tdh-day] [data-tdh-day-change]");
      // Held: no validator count and no TDH day yet, with their rooms.
      await expect(caption).toContainText("3 wallets");
      await expect(caption).not.toHaveText(/validator/);
      await expect(tdhChange).toHaveText(/^\+[\d,]+$/);
      await expect(
        page.getByRole("main").locator("[data-tdh-day] [data-tdh-day-room]")
      ).toHaveCount(1);
      const captionTree = await caption.ariaSnapshot();
      const tdhTree = await tdhItem.ariaSnapshot();
      expect(captionTree).not.toMatch(/validator/);
      expect(tdhTree).toMatch(/collected TDH/);
      expect(tdhTree).not.toMatch(/\b(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)/);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const held = await roomBoxes(page);

      hold.release();
      await expect(caption).toContainText("2 validators", {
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
        .soft(answered.caption, "the network links keep their box")
        .toEqual(held.caption);
      if (width.mobile) {
        const level = page.getByRole("main").locator("[data-profile-level]");
        await expect(tdhChange).toHaveText("+61,420 on Thu 10 Dec");
        await expect(level).not.toContainText("+61,420");
        await level
          .getByRole("button", { name: "Select a level on the chart" })
          .tap();
        await expect(page.getByRole("dialog")).toContainText(
          "+61,420 on Thu 10 Dec"
        );
        await expectNoHorizontalOverflow(page);
      }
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

test("ID statements omit a matching signed classification when there are no signed statements", async ({
  page,
  context,
  baseURL,
}) => {
  const { checkPage } = await monitorProfilePage(page, "profile-document");
  await routeIdentityPageApi(page, baseURL);
  await routeIdentityPageGateway(page, [], "profile-document");
  await hideNextDevOverlay(context);
  await seedSignedOut(context);
  await page.goto(`/${north.handle}`, { timeout: 180_000 });
  await settle(page);
  await expect(
    page.getByRole("main").locator("a[data-header-website]:visible")
  ).toHaveAttribute("href", IDENTITY_PAGE_DOCUMENT.website);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    if (width < 1024) {
      await page.getByRole("button", { name: "ID Statements" }).click();
    }
    await expect(
      page.getByText("Pseudonym", { exact: true }).filter({ visible: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy Discord" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open Website" })
    ).toHaveAttribute("href", SITE_VALUES.website);
    await expect(
      page.getByRole("heading", { name: "Signed on the 6529 Network" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Signed network details" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Earlier profile statements" })
    ).toHaveCount(0);
  }
  checkPage();
});

test("ID statement labels stay above their values as the card changes width", async ({
  page,
  context,
  baseURL,
}) => {
  const { checkPage } = await monitorProfilePage(
    page,
    "profile-with-statements"
  );
  await routeIdentityPageApi(page, baseURL);
  await routeIdentityPageGateway(page, [], "profile-with-statements");
  await hideNextDevOverlay(context);
  await seedSignedOut(context);
  await page.goto(`/${north.handle}`, { timeout: 180_000 });
  await settle(page);

  const website = page
    .getByRole("link", { name: "Open Website", exact: true })
    .filter({ hasText: /northlight\.example$/ });
  const label = website.getByText("Website", { exact: true });
  const value = website.getByText("northlight.example", { exact: true });
  const title = page.getByRole("heading", {
    name: "Signed on the 6529 Network",
  });
  const info = page.getByRole("button", { name: "Signed network details" });
  const classification = page
    .getByRole("paragraph")
    .filter({ hasText: "Classification · Pseudonym" });
  const notice =
    "The holder signed these details. Signing does not verify ownership of a linked account.";
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    if (width < 1024) {
      await page.getByRole("button", { name: "ID Statements" }).click();
    }
    await expect(classification).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy Discord" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Earlier profile statements" })
    ).toBeVisible();
    const titleBox = await title.boundingBox();
    const classificationBox = await classification.boundingBox();
    expect(classificationBox!.x).toBeCloseTo(titleBox!.x, 0);
    expect(classificationBox!.y).toBeGreaterThanOrEqual(
      titleBox!.y + titleBox!.height
    );
    await expect(page.getByText(notice)).toHaveCount(0);
    await info.click();
    await expect(page.getByRole("tooltip")).toHaveText(notice);
    await expect(info).toHaveAccessibleDescription(notice);
    await page.keyboard.press("Escape");
    await expect(page.getByText(notice)).toHaveCount(0);
    await expect(label).toHaveCSS("font-size", "12px");
    await expect(label).toHaveCSS("color", "rgb(147, 147, 159)");
    await expect(value).toHaveCSS("font-size", "14px");
    const labelBox = await label.boundingBox();
    const valueBox = await value.boundingBox();
    expect(labelBox).not.toBeNull();
    expect(valueBox).not.toBeNull();
    expect(labelBox!.x).toBeCloseTo(valueBox!.x, 0);
    expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(valueBox!.y);
    await expectNoHorizontalOverflow(page);
  }
  checkPage();
});

async function swipeLevelCards(
  page: Page,
  y: number,
  from: number,
  to: number
) {
  const client = await page.context().newCDPSession(page);
  try {
    for (let i = 0; i <= 8; i++) {
      await client.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [{ x: from + ((to - from) * i) / 8, y }],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await client.detach();
  }
}

test.describe("Single-column profile header", () => {
  test.use({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });

  test("groups the owner's numbers and keeps the compact xTDH notice above the tabs", async ({
    page,
    context,
    baseURL,
  }) => {
    const { checkPage } = await monitorProfilePage(page, "nothing-waits");
    await routeAppKitHostedReads(page);
    await routeIdentityPageApi(page, baseURL);
    await routeIdentityPageGateway(page, [], "nothing-waits");
    await page.route("**/xtdh/stats/**", (route) =>
      route.fulfill({ json: { xtdh: 30 } })
    );
    await hideNextDevOverlay(context);
    await seedSession(context, quiet.wallets[0]!, quiet);
    await page.goto(`/${quiet.handle}`, { timeout: 180_000 });
    await settle(page);
    const main = page.getByRole("main");
    const stats = main.locator("[data-profile-stats]");
    const level = main.locator("[data-profile-level]");
    const notice = main.getByTestId("xtdh-record-notice");
    const tabs = main.getByRole("navigation", { name: "Identity sections" });
    await expect(
      notice.getByRole("button", { name: "Download my xTDH record" })
    ).toBeVisible();
    await expect(stats).toContainText(/TDH.*Rep.*NIC.*Followers.*Following/);
    await expect(stats.locator("[data-tdh-day]")).toContainText(
      "+2,104 on Thu 10 Dec"
    );
    await expect(stats.locator('[data-raters="rep"]')).toContainText(
      "from 64 raters"
    );
    await expect(stats.locator('[data-raters="nic"]')).toContainText(
      "from 23 raters"
    );
    const cells = stats.locator("[data-tdh-day], [data-raters]");
    await expect(cells).toHaveCount(3);
    for (const cell of await cells.all()) {
      const [number, detail] = await Promise.all([
        cell.getByRole("link").boundingBox(),
        cell.locator(":scope > span").boundingBox(),
      ]);
      expect(detail!.x).toBeCloseTo(number!.x, 0);
      expect(detail!.y).toBeCloseTo(number!.y + number!.height, 0);
    }
    const links = main.locator("[data-network-links]");
    const history = main.getByText("Network history", { exact: true });
    await expect(links).toContainText("2 wallets");
    await expect(links).toContainText("2 validators");
    expect((await links.boundingBox())!.y).toBeCloseTo(
      (await history.boundingBox())!.y,
      0
    );
    await expect(level).not.toContainText("+2,104");
    const [banner, picture, heading, grid, summary, plot, box, row] =
      await Promise.all(
        [
          main.locator("[data-profile-banner]"),
          main.locator("[data-profile-avatar]"),
          main.locator("#profile-heading"),
          stats,
          level,
          level.locator("[data-level-ruler]"),
          notice,
          tabs,
        ].map(async (locator) => {
          const bounds = await locator.boundingBox();
          if (!bounds) throw new Error("Missing profile header element");
          return bounds;
        })
      );
    expect(banner!.height).toBe(112);
    expect(picture!.height).toBe(89);
    expect(banner!.y + banner!.height - picture!.y).toBe(55);
    expect(heading!.y - picture!.y - picture!.height).toBe(21);
    expect(grid!.height).toBe(68);
    expect(summary!.y - grid!.y - grid!.height).toBe(21);
    expect(summary!.height).toBe(166);
    expect(plot!.height).toBe(148);
    const cards = level.locator(":scope > div");
    await expect(cards).toHaveCount(2);
    const first = await cards.first().boundingBox();
    const second = await cards.last().boundingBox();
    expect(first!.x).toBe(16);
    expect(first!.width).toBe(summary!.width - 69);
    expect(second!.width).toBe(first!.width);
    expect(second!.x - first!.x - first!.width).toBe(8);
    expect(second!.y).toBe(first!.y);
    expect(box!.y - summary!.y - summary!.height).toBe(12);
    expect(box!.height).toBe(94);
    expect(row!.y - box!.y - box!.height).toBe(16);
    // Relative to the banner so an optional install prompt cannot affect the check.
    expect(row!.y - banner!.y).toBeCloseTo(645, 0);
    if (context.browser()?.browserType().name() === "chromium") {
      const y = summary!.y + summary!.height / 2;
      await swipeLevelCards(page, y, 300, 58);
      await expect(cards.last()).toBeInViewport({ ratio: 0.99 });
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await notice.boundingBox()).toEqual(box);
      expect(await tabs.boundingBox()).toEqual(row);
      await swipeLevelCards(page, y, 68, 310);
      await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await expectNoHorizontalOverflow(page);
    await level.getByRole("button", { name: "Level 61", exact: true }).tap();
    const sheet = page.getByRole("dialog", { name: "Level 61" });
    await expect(
      sheet.getByRole("heading", { name: "Level 61" })
    ).toBeVisible();
    await expect(sheet.getByRole("slider")).toBeVisible();
    checkPage();
  });
});

test.describe("at 320", () => {
  test.use({
    viewport: { width: 320, height: 720 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });

  async function visitProfile(
    page: Page,
    context: BrowserContext,
    baseURL: string | undefined,
    state: GatewayState
  ) {
    await page.route("**/*", async (route) => {
      if (LOCAL_HOSTS.has(new URL(route.request().url()).hostname)) {
        await route.fallback();
        return;
      }
      await route.abort("blockedbyclient");
    });
    await routeAppKitHostedReads(page);
    await routeIdentityPageApi(page, baseURL);
    await routeIdentityPageGateway(page, [], state);
    await hideNextDevOverlay(context);
    await seedSignedOut(context);

    await page.goto(`/${north.handle}`, { timeout: 240_000 });
    await settle(page);
    return page.getByRole("main").locator("[data-profile-level]");
  }

  test("profile details stay together without a validator link", async ({
    page,
    context,
    baseURL,
  }, testInfo) => {
    const level = await visitProfile(page, context, baseURL, "no-validators");
    const bio = page.getByRole("main").locator("#profile-about");
    const details = page.getByRole("main").locator("[data-header-details]");
    const website = page
      .getByRole("main")
      .locator("[data-header-details] a[data-header-website]");
    const wallets = page.getByRole("main").locator("[data-network-links] a");
    const history = page
      .getByRole("main")
      .getByText("Network history", { exact: true });
    await expect(website).toBeVisible();
    await expect(wallets).toHaveText(/3 wallets/);
    await expect(history).toBeVisible();
    await expect(bio).toBeVisible();
    await expect(
      page.getByRole("main").locator("a[data-header-website]")
    ).toHaveCount(1);
    await expect(level).toBeVisible();
    const originalBio = await bio.evaluateHandle((element) => element);
    for (const width of [320, 390, 568, 768, 805, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoHorizontalOverflow(page);
      const compact =
        width < 1024 || testInfo.project.name.startsWith("capacitor");
      await expect(wallets).toHaveCount(1);
      const [about, row, scale, site, summary] = await Promise.all(
        [bio, details, level, website, history].map((item) =>
          item.boundingBox()
        )
      );
      if (compact) {
        expect(about!.y - row!.y - row!.height).toBeGreaterThanOrEqual(13);
        expect(scale!.y).toBeGreaterThanOrEqual(about!.y + about!.height);
      } else {
        expect(row!.y).toBeGreaterThanOrEqual(about!.y + about!.height);
      }
      if (width >= 568) {
        const wallet = await wallets.boundingBox();
        expect(wallet!.y).toBeCloseTo(summary!.y, 0);
        expect(summary!.x - wallet!.x - wallet!.width).toBeCloseTo(
          compact ? 20 : 21,
          0
        );
        expect(site!.y).toBeCloseTo(wallet!.y, 0);
        expect(wallet!.x - site!.x - site!.width).toBeCloseTo(
          compact ? 20 : 21,
          0
        );
      }
      await page
        .getByRole("main")
        .locator("section[aria-labelledby=profile-heading]")
        .screenshot({
          path: testInfo.outputPath(`profile-${width}.png`),
          animations: "disabled",
        });
    }
    // Moving the bio across the network links must keep its expanded state.
    expect(await originalBio.evaluate((element) => element.isConnected)).toBe(
      true
    );
    await history.click();
    await expect(
      page.getByRole("main").locator("[data-chain-since]")
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("a different REP in the same level hides only the comparison", async ({
    page,
    context,
    baseURL,
  }) => {
    const scale = await visitProfile(page, context, baseURL, "different-rep");
    await expect(
      page.getByRole("main").locator("[data-network-links]")
    ).toContainText("3 wallets");
    await expect(scale.getByText("Level 134", { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("main")
        .locator("[data-profile-level]")
        .locator("[data-level-ruler]")
    ).toHaveCount(0);
    await expect(scale).not.toContainText(/TDH \+ Rep/i);
    await expect(scale.getByRole("button")).toHaveCount(0);
    await expect(
      page.getByRole("main").locator("[data-profile-stats]")
    ).toContainText("2,818,500 NIC");
    await expect(scale).not.toContainText("4,952,507");
    await expectNoHorizontalOverflow(page);
  });

  for (const [state, count] of [
    ["eight-wallets", "8 wallets"],
    ["one-wallet", "1 wallet"],
  ] as const) {
    test(`${state}: the chart scrolls with the page and the level sheet supports dragging`, async ({
      page,
      context,
      baseURL,
    }) => {
      const header = await visitProfile(page, context, baseURL, state);
      await expect(
        page.getByRole("main").locator("[data-network-links]")
      ).toContainText(count);
      await expect(header.locator("[data-level-ruler]")).toBeVisible();
      await expect(header.locator("[data-score-split]")).toBeVisible();
      const stats = page.getByRole("main").locator("[data-profile-stats]");
      const top = () =>
        stats.evaluate((node) => node.getBoundingClientRect().top + scrollY);
      const before = await top();
      await expect(stats).toBeVisible();
      const preview = header.getByRole("button", {
        name: "Select a level on the chart",
      });
      await preview.scrollIntoViewIfNeeded();
      if (context.browser()?.browserType().name() === "chromium") {
        await preview.scrollIntoViewIfNeeded();
        const origin = await page.evaluate(() => window.scrollY);
        const room = await page.evaluate(
          () => document.documentElement.scrollHeight - innerHeight - scrollY
        );
        const gesture = await preview.boundingBox();
        if (!gesture) throw new Error("Missing touch target");
        const client = await context.newCDPSession(page);
        try {
          const direction = room > 90 ? -1 : 1;
          for (let i = 0; i <= 6; i++) {
            await client.send("Input.dispatchTouchEvent", {
              type: i ? "touchMove" : "touchStart",
              touchPoints: [
                {
                  x: gesture.x + gesture.width / 2,
                  y: gesture.y + 74 + direction * i * 11,
                },
              ],
            });
          }
          await client.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          await expect
            .poll(() => page.evaluate(() => window.scrollY))
            .not.toBe(origin);
          await expect(page.getByRole("dialog")).toHaveCount(0);
        } finally {
          await client.detach();
        }
      }
      await preview.tap();
      const scale = page.getByRole("dialog");
      await expect(scale).toHaveCount(1);
      const chart = scale.getByRole("slider", {
        name: "Select a level on the chart",
      });
      await expect(chart).toHaveValue("135");
      await expect(scale.locator("[data-score-split]")).toBeVisible();
      const plot = scale.locator("[data-level-ruler]");
      const svg = plot.locator("svg");
      await plot.scrollIntoViewIfNeeded();
      const width = await svg.evaluate(
        (node) => node.getBoundingClientRect().width
      );
      await plot.tap({ position: { x: width / 2, y: 90 } });
      // Level 134 is wider. Halfway across the visible 120-150
      // chart lands on 134, never halfway across the 602-level range.
      await expect(chart).toHaveValue("134");
      const box = await svg.boundingBox();
      if (!box) throw new Error("Missing chart geometry");
      await page.mouse.move(box.x + width / 2, box.y + 80);
      await page.mouse.down();
      await page.mouse.move(box.x + width - 8, box.y + 80, { steps: 5 });
      await page.mouse.up();
      await expect(chart).toHaveValue("150");
      await scale
        .getByRole("button", { name: "Reset chart for Level 134" })
        .click();
      await expect(chart).toHaveValue("135");
      const dir = await scale.getAttribute("dir");
      await scale.evaluate((node) => node.setAttribute("dir", "rtl"));
      await chart.press("ArrowLeft");
      await expect(chart).toHaveValue("134");
      await chart.press("ArrowRight");
      await expect(chart).toHaveValue("135");
      await scale.evaluate((node, original) => {
        if (original === null) node.removeAttribute("dir");
        else node.setAttribute("dir", original);
      }, dir);
      await chart.press("ArrowLeft");
      await expect(chart).toHaveValue("134");
      await expect(scale.locator('[data-level-tick="134"]')).toBeVisible();
      await scale.getByRole("tab", { name: "Total", exact: true }).tap();
      await expect(scale.locator('[data-picked-level="134"]')).toBeVisible();
      await scale
        .getByRole("button", { name: "Reset chart for Level 134" })
        .click();
      await expect(chart).toHaveValue("135");
      fs.mkdirSync(RENDER_DIR, { recursive: true });
      await page.screenshot({
        path: path.join(RENDER_DIR, `scale-${state}-320.png`),
        animations: "disabled",
      });
      await scale.getByRole("button", { name: "Compare levels" }).click();
      const explorer = scale.locator("[data-level-explorer]");
      await expect(explorer).toHaveCSS("overflow-wrap", "anywhere");
      const amount = explorer
        .getByRole("button", { name: /Level 134 to 135/ })
        .locator("bdi");
      await expect(amount).toHaveCSS("overflow-wrap", "anywhere");
      const slider = explorer.getByRole("slider");
      await expect(
        scale.getByRole("heading", { name: "Compare levels" })
      ).toBeFocused();
      await expect(scale).toHaveCount(1);
      await expect(slider).toHaveValue("134");
      await slider.press("ArrowRight");
      await expect(slider).toHaveValue("135");
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: path.join(RENDER_DIR, `comparison-${state}-320.png`),
        animations: "disabled",
      });
      await slider.press("End");
      await expect(slider).toHaveValue("602");
      const finalStep = explorer.getByRole("button", {
        name: /Level 601 to 602/,
      });
      await expect(finalStep).toHaveAttribute("aria-pressed", "true");
      await expectNoHorizontalOverflow(page);
      const finalCost = explorer
        .getByRole("button", { name: /Level 601 to 602/ })
        .locator("bdi");
      await expect(finalCost).toHaveCount(1);
      const finalThreshold = page
        .getByRole("group", { name: "Compare levels" })
        .locator("strong bdi");
      for (const cell of [finalCost, finalThreshold]) {
        expect(
          await cell.evaluate((node) => node.getBoundingClientRect().height)
        ).toBeLessThan(24);
      }
      await page.evaluate(() => {
        document.documentElement.dir = "rtl";
      });
      await expect(explorer).toHaveCSS("direction", "rtl");
      await expect(scale.locator("[data-level-ruler]")).toHaveCSS(
        "direction",
        "ltr"
      );
      await expectNoHorizontalOverflow(page);
      await scale.getByRole("button", { name: "Close" }).click();
      await expect(slider).toHaveCount(0);
      await expect(scale).toHaveCount(0);
      expect(await top()).toBeCloseTo(before, 0);
    });
  }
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
    const figure = page.getByRole("main").locator("[data-profile-level]");
    const caption = figure.locator("[data-score-split] + div");
    await expect(
      page.getByRole("main").locator("[data-network-links]")
    ).toContainText("validator");
    await page.getByText("Network history", { exact: true }).click();
    await expect(
      page.getByRole("main").locator("[data-chain-since]")
    ).toBeVisible();
    await expect(caption).toContainText("94.8% TDH");
    await expect(
      page.getByRole("main").locator("[data-tdh-day]")
    ).toContainText("+61,420 on Thu 10 Dec");
    await expect(
      page.getByRole("main").locator("[data-level-ruler]")
    ).toBeVisible();

    await expectNoHorizontalOverflow(page);
    const layout = await caption.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const figureBox = node.parentElement!.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(node);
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
      path: path.join(RENDER_DIR, "links-three-wallets-320-rail.png"),
      animations: "disabled",
    });
    writeIndex(
      `links-three-wallets-320-rail.png | figure ${layout.figureWidth} wide | caption ${layout.captionWidth} wide, ${layout.lines} lines`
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
    .locator("[data-profile-shell]")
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
      .locator("[data-profile-shell]")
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
      const notice = header.getByText(
        "Recent Rep and NIC changes may not appear yet.",
        { exact: true }
      );
      await expect(notice).toBeVisible({ visible: delta === 0 });
      if (delta === 0) {
        await expect(notice).toHaveCSS("color", "rgb(132, 132, 144)");
      }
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
      await page
        .getByRole("navigation", { name: "Identity sections" })
        .getByRole("link", { name: "Identity", exact: true })
        .click();
      await expect(page.getByTestId("brain-activity-card")).toHaveCount(0, {
        timeout: 60000,
      });
    } else {
      await expect(
        page
          .getByRole("navigation", { name: "Identity sections" })
          .getByRole("link", { name: "Brain", exact: true })
      ).toHaveCount(0);
    }

    // Keep the fallback states above. Now load two synthetic local PNGs.
    const width = viewer === "recipient" ? 768 : 390;
    await page.setViewportSize({ width, height: 1024 });
    const avatarUrl = new URL("/fixture-avatar.png", page.url()).href;
    const bannerUrl = new URL("/fixture-banner.png", page.url()).href;
    for (const url of [avatarUrl, bannerUrl]) {
      const png = await page.evaluate((square) => {
        const canvas = document.createElement("canvas");
        canvas.width = square ? 120 : 960;
        canvas.height = square ? 120 : 240;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Missing synthetic canvas");
        ctx.fillStyle = square ? "#38bdf8" : "#1e1b4b";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = square ? "#0c4a6e" : "#4f46e5";
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height / 2, square ? 36 : 96, 0, 7);
        ctx.fill();
        return canvas.toDataURL().split(",")[1]!;
      }, url === avatarUrl);
      await page.route(url, (route) =>
        route.fulfill({
          contentType: "image/png",
          body: Buffer.from(png, "base64"),
        })
      );
    }
    await routeIdentityPageApi(
      page,
      baseURL,
      (url, payload) => {
        if (
          !url.pathname.startsWith("/api/identities/") ||
          !payload ||
          typeof payload !== "object" ||
          !("handle" in payload) ||
          payload.handle !== north.handle
        ) {
          return payload;
        }
        return { ...payload, pfp: avatarUrl, banner1: bannerUrl };
      },
      () => "completed"
    );
    delta = 0;
    root = "ab";

    for (const [part, size] of [
      ["avatar", 120],
      ["banner", 960],
    ] as const) {
      const image = page
        .getByRole("main")
        .locator("[data-profile-shell]")
        .locator(`[data-profile-${part}] img`)
        .first();
      await expect(image).toBeVisible({ timeout: 15_000 });
      await expect(image).toHaveJSProperty("naturalWidth", size);
      await image.evaluate((node) => {
        if (!(node instanceof HTMLImageElement)) throw new Error("No image");
        return node.decode();
      });
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: path.join(RENDER_DIR, `media-${viewer}-${width}.png`),
      animations: "disabled",
    });
  });
}
