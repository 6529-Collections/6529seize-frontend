import { LANGUAGE_FLAGS_URL } from "../../i18n/languageFlags";
import jaShare from "../../i18n/catalogs/page-share/ja-JP.json";
import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import { devices, type Page, type Route } from "@playwright/test";
import { buildSync } from "esbuild";
import path from "node:path";
import {
  getAppEnvironment,
  isLocalAppEnvironment,
} from "../../config/appEnvironment";
import {
  isCapacitorSimulationProject,
  isDesktopWebProject,
  isMobileWebProject,
} from "../support/surfaceSimulation";
import {
  gateSidebarHydration,
  seedSidebarCollapsedState,
} from "../support/sidebarHydration";
import { installSectionTrackingFixture } from "../support/sectionTrackingFixture";
import { installReadonlyMutationGuard } from "../support/readonlyMutationGuard";
import { RESPONSE_TIMEOUT_MS } from "../support/routeReadiness";
import { isolateHomeArtworkDocuments } from "../support/homeArtworkIsolation";
import { installLocalCountryCheck } from "../support/localCountryCheck";
import { routeAppKitHostedReads } from "../support/appKitHostedReads";
import {
  comingUpLeaderboard,
  comingUpLeaderboardPattern,
  comingUpSettings,
  comingUpWave,
  installActiveMintStatus,
  installComingUpFixture,
  installCompletedMintStatus,
  loadingTestArtwork,
} from "./homeDropFixtures";

test.use({ devRoutes: ["/"] });

test("homepage fixture isolates only the artwork document, not other frames @smoke @medium @large", async ({
  page,
}) => {
  const originalDocuments: string[] = [];
  await page.route("https://home-artwork-fixture.test/**", (route) => {
    originalDocuments.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body><p>Original child document</p></body></html>",
    });
  });
  await isolateHomeArtworkDocuments(page);
  await page.setContent(`
    <main>
      <section data-home-drop="next">
        <iframe title="Homepage fixture artwork" src="https://home-artwork-fixture.test/artwork"></iframe>
      </section>
      <iframe title="Unrelated fixture frame" src="https://home-artwork-fixture.test/unrelated"></iframe>
    </main>
  `);
  const artwork = page.getByTitle("Homepage fixture artwork").contentFrame();
  await expect(
    artwork.getByText("Isolated homepage artwork fixture", { exact: true })
  ).toBeVisible();
  await expect(artwork.getByText("Original child document")).toHaveCount(0);
  await expect(
    page
      .getByTitle("Unrelated fixture frame")
      .contentFrame()
      .getByText("Original child document", { exact: true })
  ).toBeVisible();
  expect(originalDocuments).toEqual(["/unrelated"]);
});

test("Sidebar session fixture seeds only the top frame, not sandboxed artwork @smoke @medium @large", async ({
  context,
}) => {
  const origin = "https://sidebar-fixture.example.test";
  await context.route(`${origin}/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body:
        new URL(route.request().url()).pathname === "/artwork"
          ? "<p>Sandboxed artwork</p>"
          : '<main><h1>Sidebar fixture</h1><iframe title="Artwork" sandbox="allow-scripts" src="/artwork"></iframe></main>',
    })
  );

  // Reproduce the old initializer on an isolated control page. App-page error
  // assertions remain unchanged; only this deliberate negative control records
  // the expected SecurityError instead of treating it as an app regression.
  const control = await context.newPage();
  const controlErrors: Error[] = [];
  control.on("pageerror", (error) => controlErrors.push(error));
  await control.addInitScript(() => {
    globalThis.sessionStorage.setItem("sidebarCollapsed", "true");
  });
  await control.goto(origin, { waitUntil: "domcontentloaded" });
  await expect(
    control
      .getByTitle("Artwork", { exact: true })
      .contentFrame()
      .getByText("Sandboxed artwork", { exact: true })
  ).toBeVisible();
  await expect
    .poll(() =>
      controlErrors.some(
        (error) =>
          error.name === "SecurityError" && /sessionStorage/.test(error.message)
      )
    )
    .toBe(true);
  await control.close();

  for (const collapsed of [true, false]) {
    const page = await context.newPage();
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await seedSidebarCollapsedState(page, collapsed);
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Sidebar fixture" })
    ).toBeVisible();
    await expect(
      page
        .getByTitle("Artwork", { exact: true })
        .contentFrame()
        .getByText("Sandboxed artwork", { exact: true })
    ).toBeVisible();
    expect(
      await page.evaluate(() => sessionStorage.getItem("sidebarCollapsed"))
    ).toBe(String(collapsed));
    expect(errors).toEqual([]);
    await page.close();
  }
});

test.describe("Initial homepage HTML", () => {
  test.use({ javaScriptEnabled: false });

  test("home renders only resolved drop headings before browser data loads @smoke @medium @large", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const main = page.getByRole("main").first();
    await expect(main).toBeAttached();
    const intro = main.getByRole("region", { name: "New to 6529" });
    await expect(
      intro.getByRole("button", { name: "Connect wallet" })
    ).toBeVisible();
    await expect(
      intro.getByRole("link", { name: "Start here" })
    ).toHaveAttribute("href", "/join-6529");
    const labelledCards = page
      .getByRole("main")
      .first()
      .locator("[data-home-drop]");
    const headings = main.getByText(/^(Latest Drop|Next Drop)$/, {
      exact: true,
    });
    const headingCount = await headings.count();
    expect(headingCount).toBeLessThanOrEqual(1);
    await expect(labelledCards).toHaveCount(headingCount);
    if (headingCount === 1) {
      await expect(
        labelledCards.getByText(/^(Latest Drop|Next Drop)$/, { exact: true })
      ).toHaveCount(1);
    }
  });
});

async function expectDesktopEnvironmentOverlay(page: Page) {
  const sidebar = page.getByLabel("Primary sidebar", { exact: true });
  const logo = sidebar.getByRole("img", { name: "6529Seize", exact: true });
  const home = sidebar.getByRole("link", { name: /^6529Seize/ });
  await expect(home).toHaveAttribute("href", "/");
  await expect(home).toHaveCSS("width", "40px");
  await expect(home).toHaveCSS("height", "40px");
  const railBox = await sidebar.boundingBox();
  const logoBox = await logo.boundingBox();
  const scrollBox = await page
    .getByLabel("Primary sidebar", { exact: true })
    .locator('[data-sidebar-scroll="true"]')
    .boundingBox();
  // The production header is 64px tall after the rail's 8px top padding.
  // Every environment uses these same logo and navigation coordinates.
  expect(logoBox!.x).toBe(railBox!.x + 20);
  expect(logoBox!.y).toBe(railBox!.y + 20);
  expect(scrollBox!.y).toBe(railBox!.y + 72);

  const environment = getAppEnvironment(page.url());
  if (!environment.badge) {
    await expect(
      sidebar.getByRole("img", { name: /^Environment:/ })
    ).toHaveCount(0);
    return;
  }
  const label = `Environment: ${environment.badge} (${environment.host})`;
  const badge = sidebar.getByRole("img", { name: label, exact: true });
  await expect(home).toHaveAccessibleName(`6529Seize ${label}`);
  await expect(badge).toHaveCSS("pointer-events", "none");
  await expect(badge).toHaveCSS("position", "absolute");
  const badgeBox = await badge.boundingBox();
  expect(badgeBox!.x + badgeBox!.width / 2).toBeCloseTo(
    logoBox!.x + logoBox!.width / 2,
    0
  );
  expect(badgeBox!.y + badgeBox!.height / 2).toBeCloseTo(
    logoBox!.y + logoBox!.height / 2,
    0
  );
  const port = new URL(page.url()).port;
  const expectedLines =
    isLocalAppEnvironment(page.url()) && port
      ? ["LCL", port]
      : [environment.badge];
  const lines = sidebar
    .getByRole("img", { name: label, exact: true })
    .locator(":scope > span");
  await expect(lines).toHaveText(expectedLines);
  if (expectedLines.length === 2) {
    const first = await lines.nth(0).boundingBox();
    const second = await lines.nth(1).boundingBox();
    expect(second!.y).toBeGreaterThanOrEqual(first!.y + first!.height);
  }
  expect(
    await badge.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const target = element.ownerDocument.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2
      );
      return target?.closest("a") === element.closest("a");
    })
  ).toBe(true);
}

test.describe("Coming up local decision time", () => {
  test.use({ timezoneId: "Asia/Shanghai", locale: "en-US" });

  test("Coming up shows the existing wave decision in the visitor timezone @smoke @medium @large", async ({
    page,
  }, testInfo) => {
    const now = new Date("2026-10-26T12:00:00Z");
    const decision = new Date("2026-10-26T16:00:00Z");
    await page.clock.setFixedTime(now);
    await installComingUpFixture(page);
    // Settle the synthetic mint instead of retaining live server artwork while
    // resizing and scrolling to the independently mocked decision timestamp.
    await installCompletedMintStatus(page);
    let waveRequests = 0;
    await page.route(`**/api/waves/${comingUpWave.id}`, (route) => {
      waveRequests += 1;
      return route.fulfill({
        json: {
          ...comingUpWave,
          wave: { next_decision_time: decision.getTime() },
        },
      });
    });
    await page.route(comingUpLeaderboardPattern, (route) =>
      route.fulfill({ json: comingUpLeaderboard })
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForComingUpLayoutReady(page, RESPONSE_TIMEOUT_MS);
    const section = page.getByRole("region", {
      name: "Coming up",
      exact: true,
    });
    const decisionLabel = page
      .getByRole("region", { name: "Coming up", exact: true })
      .locator("time");
    await expect(decisionLabel).toHaveText("Next result tomorrow at 00:00.");
    await expect(decisionLabel).toHaveAttribute(
      "datetime",
      decision.toISOString()
    );
    await expect(
      section.getByText("Next in queue and current vote leaders.", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      section.getByRole("link", { name: "View all", exact: true })
    ).toHaveAttribute("href", `/waves/${comingUpWave.id}`);
    expect(waveRequests).toBe(1);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 1100 });
      await decisionLabel.scrollIntoViewIfNeeded();
      await expectNoHorizontalOverflow(page);
      await section.screenshot({
        path: testInfo.outputPath(`decision-${width}.png`),
      });
    }
  });
});

// Use the website's browser dictionary boundary in these standalone fixtures.
// Sending every locale in one inline script exceeds Chromium's message limit.
async function loadLayoutFixture(page: Page, contents: string) {
  const { outputFiles } = buildSync({
    stdin: { resolveDir: process.cwd(), contents },
    alias: {
      "@/i18n/localeDictionaries": "./i18n/localeDictionaries.browser.ts",
    },
    outdir: "home-layout",
    entryNames: "layout",
    bundle: true,
    splitting: true,
    format: "esm",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    write: false,
  });
  const assets = new Map(
    outputFiles.map((file) => [path.basename(file.path), file])
  );
  const base = new URL("/__home-layout/", page.url());
  await page.route(base.href + "*", (route) => {
    const name = new URL(route.request().url()).pathname.slice(
      base.pathname.length
    );
    const file = assets.get(name);
    if (!file) return route.abort();
    return route.fulfill({
      contentType: name.endsWith(".css") ? "text/css" : "text/javascript",
      body: Buffer.from(file.contents),
    });
  });
  if (assets.has("layout.css")) {
    await page.addStyleTag({ url: new URL("layout.css", base).href });
  }
  await page.addScriptTag({
    type: "module",
    url: new URL("layout.js", base).href,
  });
}

test("Subscription Minting stays readable with the reference layout @smoke @medium @large", async ({
  page,
}, testInfo) => {
  await installComingUpFixture(page);
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const documentStyle = await page.evaluate(() => ({
    styles: Array.from(
      document.head.querySelectorAll('link[rel="stylesheet"], style'),
      (element) => element.outerHTML
    ).join(""),
    bodyClass: document.body.className,
  }));
  const fixtureUrl = new URL("/__subscription-layout-fixture", page.url()).href;
  await page.route(fixtureUrl, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<html><head><meta name="viewport" content="width=device-width, initial-scale=1">${documentStyle.styles}</head>
      <body class="${documentStyle.bodyClass}"><main data-home-drop class="tailwind-scope tw-group/home-drop" style="width:calc(100% - 72px);max-width:600px;margin:24px auto">
        <div id="subscription-fixture"></div></main></body></html>`,
    })
  );
  await page.goto(fixtureUrl);
  await loadLayoutFixture(
    page,
    `
        import { createElement } from 'react';
        import { createRoot } from 'react-dom/client';
        import Row from './components/home/now-minting/MemeSubscriptionAwarenessRow';
        const states = [
          { subscribed: false, subscriptionsCount: 564, profileCoverageSummary: 'Not configured · 0 ETH' },
          { subscribed: true, subscribedCount: 12, subscriptionsCount: 123456789, profileCoverageSummary: 'Ready · 12 mints · 0.78348 ETH' },
          { subscribed: false, subscriptionsCountLoading: true },
          { subscribed: true, subscribedCount: 7, requestLabel: 'Requested 7 · Eligible 5', subscriptionsCount: 5 },
          { subscribed: true, subscribedCount: 2, subscriptionsCount: 564, profileSubscriptionsActionLabel: 'Choose drops', profileCoverageSummary: 'Manual · 0.18 ETH · 4 drops funded' }
        ];
        createRoot(document.getElementById('subscription-fixture')).render(
          createElement('div', { className: 'tw-space-y-6' }, ...states.map((props, index) =>
            createElement('section', { key: index, 'aria-label': 'Subscription state ' + index },
              createElement(Row, { ...props, tooltipLabel: 'Subscription status', profileSubscriptionsHref: '/fixture/subscriptions' })
            )
          ))
        );`
  );
  await expect(
    page.getByText("Subscription Minting", { exact: true })
  ).toHaveCount(5);
  await expect(
    page.getByText("Requested 7 · Eligible 5", { exact: true })
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 375, 390, 430, 640, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const region of await page.getByRole("region").all()) {
      const heading = await region
        .getByText("Subscription Minting", { exact: true })
        .boundingBox();
      const action = region.getByRole("link", {
        name: /^(Set up|Manage|Choose drops)$/,
      });
      const actionBox = await action.boundingBox();
      const infoBox = await region
        .getByRole("link", { name: "Learn more about The Memes subscriptions" })
        .boundingBox();
      const toggleBox = await region
        .getByRole("img", { name: "Subscription status", exact: true })
        .boundingBox();
      if (!heading || !actionBox || !infoBox || !toggleBox)
        throw new Error("Subscription controls must be visible");
      expect(actionBox.height).toBeGreaterThanOrEqual(24);
      const card = await region.boundingBox();
      if (!card) throw new Error("Subscription card must be visible");
      // The requested action stays at the far right. Very narrow cards stack
      // it below the details to preserve readable labels and every control.
      expect(card.x + card.width - (actionBox.x + actionBox.width)).toBe(17);
      expect(infoBox.y).toBeGreaterThan(heading.y + heading.height);
      if (card.width < 226) {
        expect(actionBox.y).toBeGreaterThanOrEqual(infoBox.y + infoBox.height);
      } else {
        expect(actionBox.x).toBeGreaterThanOrEqual(heading.x + heading.width);
        expect(actionBox.y).toBeLessThanOrEqual(heading.y + heading.height);
        expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(infoBox.y);
      }
      if (card.width >= 354) {
        expect(heading.height).toBeLessThanOrEqual(20);
        expect(Math.abs(toggleBox.y - heading.y)).toBeLessThanOrEqual(2);
        expect(toggleBox.x - (heading.x + heading.width)).toBeCloseTo(8, 0);
      }
      const overflowingElements = await region.evaluate((element) =>
        Array.from(element.querySelectorAll("*"))
          .filter(
            (child) =>
              child instanceof HTMLElement &&
              child.clientWidth > 0 &&
              !child.classList.contains("tw-sr-only") &&
              child.scrollWidth > child.clientWidth + 1
          )
          .map((child) => ({
            tag: child.tagName,
            text: child.textContent,
            className: child.className,
            clientWidth: child.clientWidth,
            scrollWidth: child.scrollWidth,
          }))
      );
      expect(
        overflowingElements,
        `Subscription content must fit at ${width}px`
      ).toEqual([]);
    }
    await expectNoHorizontalOverflow(page);
    if (width === 390 || width === 1280) {
      await page.screenshot({
        path: testInfo.outputPath(`subscription-${width}.png`),
        fullPage: true,
      });
    }
  }
});

// Initial fixture data uses the response budget, not the interaction deadline.
async function waitForComingUpLayoutReady(
  page: Page,
  timeout = RESPONSE_TIMEOUT_MS
) {
  const artwork = page.getByRole("main").first().getByRole("img", {
    name: loadingTestArtwork.name,
    exact: true,
  });
  await expect(artwork).toBeVisible({ timeout });
  await expect(
    page.getByRole("region", { name: "How to start", exact: true })
  ).toBeVisible({ timeout });
  await page.evaluate(() => document.fonts.ready);
}

for (const cardCount of [1, 3]) {
  test(`Coming Up sizes ${cardCount} cards for the available width @smoke @medium @large`, async ({
    page,
  }, testInfo) => {
    await installComingUpFixture(page);
    await installCompletedMintStatus(page);
    await page.route("**/coming-up-layout-*.png", (route) => {
      const rank = Number(
        /coming-up-layout-(\d)/.exec(route.request().url())?.[1]
      );
      const height = [400, 600, 200][rank - 1]!;
      return route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${height}"><rect width="400" height="${height}" fill="#777"/></svg>`,
      });
    });
    await page.route(comingUpLeaderboardPattern, (route) =>
      route.fulfill({
        json: {
          ...comingUpLeaderboard,
          count: cardCount,
          drops: comingUpLeaderboard.drops
            .slice(0, cardCount)
            .map((drop, index) => ({
              ...drop,
              media: [
                {
                  mime_type: "image/png",
                  url: `https://d3lqz0a4bldqgf.cloudfront.net/drops/coming-up-layout-${index + 1}.png`,
                },
              ],
            })),
        },
      })
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForComingUpLayoutReady(page);
    const cards = page
      .getByRole("region", { name: "Coming up", exact: true })
      .getByTestId("coming-up-cards");
    await expect(
      cards.getByRole("link", { name: /^Coming Up artwork / })
    ).toHaveCount(cardCount);
    const artworkFrames = cards.getByTestId("coming-up-artwork");
    for (const frame of await artworkFrames.all()) {
      await frame.scrollIntoViewIfNeeded();
      await expect(frame.getByRole("img")).toHaveCSS("opacity", "1");
    }
    const widths = [320, 390, 639, 640, 767, 768, 1024, 1280, 1920];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await cards
        .getByRole("link", { name: /^Coming Up artwork / })
        .first()
        .scrollIntoViewIfNeeded();
      const geometry = await cards.evaluate((element) => {
        const style = getComputedStyle(element);
        const section = element.closest("section")!;
        const sectionStyle = getComputedStyle(section);
        return {
          sectionAvailable:
            section.clientWidth -
            Number.parseFloat(sectionStyle.paddingLeft) -
            Number.parseFloat(sectionStyle.paddingRight),
          available:
            element.clientWidth -
            Number.parseFloat(style.paddingLeft) -
            Number.parseFloat(style.paddingRight),
          cards: Array.from(element.children, (card) =>
            card.getBoundingClientRect().toJSON()
          ),
          top: element.getBoundingClientRect().top,
          overflow: element.scrollWidth - element.clientWidth,
        };
      });
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      expect(geometry.available).toBeCloseTo(geometry.sectionAvailable, 0);
      if (width < 768) {
        for (const [index, card] of geometry.cards.entries()) {
          expect(card.width).toBeCloseTo(geometry.available, 0);
          if (index > 0) {
            const previous = geometry.cards[index - 1]!;
            expect(card.top - previous.bottom).toBeCloseTo(24, 0);
            expect(card.left).toBeCloseTo(previous.left, 0);
          }
        }
        // Every card participates in page scrolling; there is no nested swipe row.
        const lastCard = cards.getByRole("link", {
          name: `Coming Up artwork ${cardCount}`,
          exact: true,
        });
        await lastCard.scrollIntoViewIfNeeded();
        await expect(lastCard).toBeInViewport();
        if (cardCount > 1) {
          await expect
            .poll(
              () =>
                cards.evaluate(
                  (element) => element.getBoundingClientRect().top
                ),
              { message: `Page scroll reaches the final card at ${width}px` }
            )
            .toBeLessThan(geometry.top);
        }
      } else {
        const columns = width < 1024 ? 2 : 3;
        const gap = width < 1024 ? 16 : 20;
        expect(geometry.cards[0]!.width).toBeCloseTo(
          (geometry.available - gap * (columns - 1)) / columns,
          0
        );
      }
      for (const frame of await artworkFrames.all()) {
        const artwork = await frame.evaluate((element) => {
          const image = element.querySelector("img")!;
          const bounds = element.getBoundingClientRect();
          const card = element.parentElement!;
          const cardStyle = getComputedStyle(card);
          return {
            width: bounds.width,
            cardInnerWidth:
              card.getBoundingClientRect().width -
              Number.parseFloat(cardStyle.borderLeftWidth) -
              Number.parseFloat(cardStyle.borderRightWidth),
            height: bounds.height,
            imageHeight: image.getBoundingClientRect().height,
            ratio: image.naturalHeight / image.naturalWidth,
            fit: getComputedStyle(image).objectFit,
          };
        });
        expect(artwork.fit).toBe("contain");
        expect(artwork.width).toBeCloseTo(artwork.cardInnerWidth, 0);
        expect(artwork.height).toBeCloseTo(
          artwork.width * (width < 768 ? artwork.ratio : 4 / 3),
          0
        );
        if (width < 768) {
          expect(artwork.imageHeight).toBeCloseTo(artwork.height, 0);
        }
      }
      await expectNoHorizontalOverflow(page);
    }
    await cards.scrollIntoViewIfNeeded();
    await cards.screenshot({
      path: testInfo.outputPath(`coming-up-${cardCount}-cards.png`),
    });
  });
}

test.describe("Coming up avatar density", () => {
  test.use({ deviceScaleFactor: 3 });

  test("requests enough avatar pixels for the screen density @smoke @medium @large", async ({
    page,
  }, testInfo) => {
    await installComingUpFixture(page);
    await installCompletedMintStatus(page);
    const avatar =
      "https://media.6529usercontent.com/ipfs/coming-up-avatar-fixture";
    const optimizedWidths: number[] = [];
    await page.route(avatar, (route) =>
      route.fulfill({
        status: 206,
        contentType: "image/jpeg",
        headers: { "access-control-allow-origin": "*" },
        body: Buffer.from([0xff, 0xd8, 0xff]),
      })
    );
    await page.route("**/_next/image?*", (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get("url") !== avatar) return route.fallback();
      const width = Number(url.searchParams.get("w"));
      optimizedWidths.push(width);
      return route.fulfill({
        contentType: "image/svg+xml",
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}"><rect width="100%" height="100%" fill="#5689bd"/></svg>`,
      });
    });
    await page.route(comingUpLeaderboardPattern, (route) =>
      route.fulfill({
        json: {
          ...comingUpLeaderboard,
          drops: comingUpLeaderboard.drops.map((drop) => ({
            ...drop,
            author: { ...drop.author, pfp: avatar },
          })),
        },
      })
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForComingUpLayoutReady(page);
    const section = page.getByRole("region", {
      name: "Coming up",
      exact: true,
    });
    const artist = section
      .getByRole("link", { name: "coming-up-artist", exact: true })
      .first();
    const image = section
      .getByRole("link", { name: "coming-up-artist", exact: true })
      .first()
      .locator("img");
    await expect(image).toHaveJSProperty("complete", true);
    await expect.poll(() => optimizedWidths.length).toBeGreaterThan(0);
    for (const width of optimizedWidths) {
      expect(width).toBeGreaterThanOrEqual(84);
      expect(width).toBeLessThanOrEqual(128);
    }
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(image).toHaveCSS("width", "28px");
    await expect(image).toHaveCSS("height", "28px");
    await expect(image).toHaveCSS("object-fit", "cover");
    await expect(image).toHaveAttribute("alt", "");
    await expect(artist).toHaveAttribute("href", "/coming-up-artist");
    await artist.focus();
    await expect(artist).toBeFocused();
    await expectNoHorizontalOverflow(page);
    await image.screenshot({
      path: testInfo.outputPath("coming-up-avatar-dpr3.png"),
    });
  });
});

test("Coming Up keeps collaborator credits compact and accessible @smoke @medium @large", async ({
  page,
}, testInfo) => {
  await installComingUpFixture(page);
  const collaborators = Array.from({ length: 5 }, (_, index) => ({
    id: `credit-${index}`,
    handle: `collaborator-with-a-long-name-${index}`,
    display: `Collaborator ${index}`,
    pfp: loadingTestArtwork.image,
  }));
  await page.route("**/api/identities/credit-*", (route) =>
    route.fulfill({ status: 503, json: { error: "Unavailable" } })
  );
  await page.route(comingUpLeaderboardPattern, (route) =>
    route.fulfill({
      json: {
        ...comingUpLeaderboard,
        drops: comingUpLeaderboard.drops.map((drop, index) => ({
          ...drop,
          author: { ...drop.author, pfp: loadingTestArtwork.image },
          collaborators:
            index === 0 ? collaborators : collaborators.slice(0, 2 - index),
        })),
      },
    })
  );
  // A late discovery failure can shorten the page and clamp its scroll
  // position while the cursor is over a credit. Keep this fixture local.
  await page.route("**/api/v2/waves?*", (route) =>
    route.fulfill({
      json: { data: [], page: 1, count: 0, next: false },
    })
  );
  const discoveryReady = page.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/v2/waves"
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await discoveryReady;
  await expect(
    page.getByRole("heading", { name: "Tired of bot replies?", exact: true })
  ).toHaveCount(0);
  const section = page.getByRole("region", { name: "Coming up", exact: true });
  const more = section.getByRole("link", {
    name: "+3 more View all collaborators on this drop",
  });
  await expect(more).toHaveText("+3 more View all collaborators on this drop", {
    timeout: RESPONSE_TIMEOUT_MS,
  });
  await expect(more).toHaveAttribute(
    "href",
    `/waves/${comingUpWave.id}?drop=coming-up-1`
  );
  // Auth restoration adds the signed-out sections above these cards. Wait
  // before measuring or hovering so that insertion cannot move the target.
  await expect(
    page.getByRole("region", { name: "How to start", exact: true })
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await more.scrollIntoViewIfNeeded();
  const layout = await more.evaluate((link) => {
    const credit = link.parentElement!.parentElement!.parentElement!;
    const stack = credit.firstElementChild!;
    const names = credit.lastElementChild!;
    const avatarBoxes = Array.from(stack.children).map((avatar) =>
      avatar.getBoundingClientRect().toJSON()
    );
    return {
      avatars: stack.querySelectorAll("img").length,
      avatarBoxes,
      stackRight: stack.getBoundingClientRect().right,
      namesLeft: names.getBoundingClientRect().left,
      overflow: credit.scrollWidth > credit.clientWidth,
      targets: Array.from(names.querySelectorAll("a"), (target) => {
        const { width, height } = target.getBoundingClientRect();
        return { width, height };
      }),
      firstZ: getComputedStyle(stack.firstElementChild!).zIndex,
      secondZ: getComputedStyle(stack.children[1]!).zIndex,
      nameStyles: Array.from(names.querySelectorAll("a[title]")).map(
        (name) => ({
          ellipsis: getComputedStyle(name).textOverflow,
          whiteSpace: getComputedStyle(name).whiteSpace,
        })
      ),
    };
  });
  expect(layout.avatars).toBe(4);
  expect(layout.avatarBoxes[1]!.left).toBeLessThan(
    layout.avatarBoxes[0]!.right
  );
  expect(Number(layout.firstZ)).toBeGreaterThan(Number(layout.secondZ));
  expect(layout.namesLeft).toBeGreaterThan(layout.stackRight);
  expect(layout.overflow).toBe(false);
  expect(layout.targets).toHaveLength(4);
  for (const target of layout.targets) {
    expect(target.width).toBeGreaterThanOrEqual(24);
    expect(target.height).toBeGreaterThanOrEqual(24);
  }
  for (const styles of layout.nameStyles) {
    expect(styles).toEqual({ ellipsis: "ellipsis", whiteSpace: "nowrap" });
  }
  if (isDesktopWebProject(testInfo.project.name)) {
    const artists = section.getByRole("link", {
      name: "coming-up-artist",
      exact: true,
    });
    await expect(artists.first()).toHaveCSS("color", "rgb(147, 147, 159)");
    await artists.first().hover();
    await expect(artists.first()).toHaveCSS("color", "rgb(206, 207, 212)");
    const soloArtistName = section
      .getByRole("link", { name: "coming-up-artist", exact: true })
      .nth(2)
      .locator("span");
    await expect(soloArtistName).toHaveCSS("color", "rgb(147, 147, 159)");
    for (const name of [artists.first(), soloArtistName]) {
      await expect(name).toHaveCSS("font-size", "14px");
      await expect(name).toHaveCSS("font-weight", "500");
    }
    await artists.nth(2).hover();
    await expect(soloArtistName).toHaveCSS("color", "rgb(255, 255, 255)");
  }
  await more.focus();
  await expect(more).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await section.screenshot({
    path: testInfo.outputPath("collaborator-credits.png"),
  });
});

test("Coming Up loads without a homepage Boosted section or request @smoke @medium @large", async ({
  page,
}) => {
  await installComingUpFixture(page);
  await page.route(comingUpLeaderboardPattern, (route) =>
    route.fulfill({ json: comingUpLeaderboard })
  );
  const boostedRequests: string[] = [];
  await page.route("**/api/v2/boosted-drops?*", async (route) => {
    boostedRequests.push(route.request().url());
    await route.fulfill({ json: { data: [], page: 1, count: 0, next: false } });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const comingUp = page.getByRole("region", { name: "Coming up", exact: true });
  await expect(
    comingUp.getByRole("link", { name: "Coming Up artwork 3", exact: true })
  ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
  await expect(
    page.getByRole("heading", { name: "Boosted Drops", exact: true })
  ).toHaveCount(0);
  expect(boostedRequests).toEqual([]);
  await expectNoHorizontalOverflow(page);
});

test("Coming Up retains cards across navigation and a failed refresh @smoke @medium @large", async ({
  page,
}) => {
  await page.clock.install();
  await installComingUpFixture(page);
  let requests = 0;
  let failing = false;
  await page.route(comingUpLeaderboardPattern, (route) => {
    requests += 1;
    return failing
      ? route.fulfill({
          status: 503,
          json: { error: "Temporarily unavailable" },
        })
      : route.fulfill({ json: comingUpLeaderboard });
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const comingUp = page.getByRole("region", { name: "Coming up", exact: true });
  await expect(
    comingUp.getByRole("link", { name: "Coming Up artwork 3", exact: true })
  ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
  expect(requests).toBe(1);

  await Promise.all([
    page.waitForURL(/\/join-6529$/, { waitUntil: "domcontentloaded" }),
    page.getByRole("link", { name: "Start here", exact: true }).click(),
  ]);
  await page.goBack();
  await expect(
    comingUp.getByRole("link", { name: "Coming Up artwork 3", exact: true })
  ).toBeVisible();
  expect(requests).toBe(1);

  await Promise.all([
    page.waitForURL(/\/join-6529$/, { waitUntil: "domcontentloaded" }),
    page.getByRole("link", { name: "Start here", exact: true }).click(),
  ]);
  await page.clock.fastForward(61_000);
  failing = true;
  const failedRefresh = page.waitForResponse(
    (response) =>
      comingUpLeaderboardPattern(new URL(response.url())) &&
      response.status() === 503
  );
  await page.goBack();
  await failedRefresh;
  await expect(
    comingUp.getByRole("link", { name: "Coming Up artwork 3", exact: true })
  ).toBeVisible();
  await expect(comingUp.getByRole("alert")).toHaveCount(0);
  await expect(
    comingUp.getByRole("button", { name: "Try again", exact: true })
  ).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

for (const slowEndpoint of ["leaderboard", "settings"] as const) {
  test(`Coming Up accepts ${slowEndpoint} responses after 15 seconds @smoke @medium @large`, async ({
    page,
  }) => {
    await page.clock.install();
    await installComingUpFixture(page);
    let requests = 0;
    let markRequestStarted!: () => void;
    const requestStarted = new Promise<void>((resolve) => {
      markRequestStarted = resolve;
    });
    let releaseResponse!: () => void;
    const responseReady = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });
    // Count and hold only the page's own requests. Embedded artwork may call
    // the same endpoint; those requests get the fixture at once.
    const fromMainFrame = (route: Route) =>
      route.request().frame() === page.mainFrame();
    await page.route(comingUpLeaderboardPattern, async (route) => {
      if (slowEndpoint === "leaderboard" && fromMainFrame(route)) {
        requests += 1;
        markRequestStarted();
        await responseReady;
      }
      await route.fulfill({ json: comingUpLeaderboard });
    });
    if (slowEndpoint === "settings") {
      await page.route("**/api/settings", async (route) => {
        if (fromMainFrame(route)) {
          requests += 1;
          markRequestStarted();
          await responseReady;
        }
        await route.fulfill({ json: comingUpSettings });
      });
    }
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      const comingUp = page.getByRole("region", {
        name: "Coming up",
        exact: true,
      });
      // Hydration may start the request later on a busy runner. Start the
      // delayed-response experiment only after its request and UI are ready.
      await requestStarted;
      expect(requests).toBe(1);
      if (slowEndpoint === "leaderboard") {
        await expect(comingUp.getByRole("status")).toHaveText(
          "Loading upcoming artwork…",
          { timeout: RESPONSE_TIMEOUT_MS }
        );
      }
      await page.clock.fastForward(20_000);
      if (slowEndpoint === "leaderboard") {
        await expect(comingUp.getByRole("status")).toHaveText(
          "Loading upcoming artwork…"
        );
      } else {
        await expect(comingUp).toHaveCount(0);
      }
      await expect(comingUp.getByRole("alert")).toHaveCount(0);
      await expect(
        comingUp.getByRole("button", { name: "Try again", exact: true })
      ).toHaveCount(0);
      expect(requests).toBe(1);
      releaseResponse();
      await expect(
        comingUp.getByRole("link", { name: "Coming Up artwork 3", exact: true })
      ).toBeVisible();
      await expect(comingUp.getByRole("status")).toHaveCount(0);
      expect(requests).toBe(1);
      await expectNoHorizontalOverflow(page);
    } finally {
      releaseResponse();
    }
  });
}

test("Discover controls fade offscreen options and hide the scrollbar @smoke @medium @large", async ({
  page,
  browserName,
}, testInfo) => {
  await page.route("**/api/v2/waves?*", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { data: [], page: 1, count: 0, next: false },
    })
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  const controls = page.getByRole("group", { name: "Discovery controls" });
  const sortSheet = page.getByRole("dialog", { name: "Wave discovery sort" });
  const phoneSort = page.getByRole("button", {
    name: "Wave discovery sort: Balanced",
  });
  await expect(
    page.getByRole("tab", { name: "Worth Checking Out" })
  ).toBeVisible();
  await expect(controls).not.toBeAttached();
  await phoneSort.click();
  await expect(sortSheet.getByRole("radio")).toHaveCount(4);
  await expect(
    sortSheet.getByRole("radio", { name: "REP 60+" })
  ).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Escape");
  await expect(sortSheet).not.toBeVisible();
  await expect(phoneSort).toBeFocused();

  // Phones use the sheet. Exercise overflow in the inline row with enlarged text.
  await page.setViewportSize({ width: 640, height: 1000 });
  await page.addStyleTag({
    content:
      "@media (max-width: 767px) { html { font-size: 150% !important; } }",
  });
  const scroller = page
    .getByRole("group", { name: "Discovery controls" })
    .locator("[data-discovery-controls-scroll]");
  const leftFade = page
    .getByRole("group", { name: "Discovery controls" })
    .locator('[data-wave-tabs-fade="left"]');
  const rightFade = page
    .getByRole("group", { name: "Discovery controls" })
    .locator('[data-wave-tabs-fade="right"]');
  const leftArrow = controls.getByRole("button", {
    name: "Scroll filters left",
  });
  const rightArrow = controls.getByRole("button", {
    name: "Scroll filters right",
  });
  await expect(scroller).toHaveCSS("scrollbar-width", "none");
  if (browserName !== "firefox") {
    expect(
      await scroller.evaluate(
        (element) => getComputedStyle(element, "::-webkit-scrollbar").display
      )
    ).toBe("none");
  }
  await expect(leftFade).toHaveCSS("opacity", "0");
  await expect(rightFade).toHaveCSS("opacity", "1");
  await expect(rightFade).toHaveCSS("pointer-events", "none");
  await controls.screenshot({
    path: testInfo.outputPath("controls-start.png"),
  });

  await rightArrow.click();
  await expect(leftFade).toHaveCSS("opacity", "1");
  await expect(rightFade).toHaveCSS("opacity", "0");
  await expect(leftArrow).toBeFocused();
  await controls.getByRole("radio", { name: "REP 60+" }).click();
  await expect(page).toHaveURL(/filter=REP_60/);
  await expect(
    controls.getByRole("radio", { name: "REP 60+" })
  ).toHaveAttribute("aria-checked", "true");
  await controls.screenshot({ path: testInfo.outputPath("controls-end.png") });

  await leftArrow.click();
  await controls
    .getByRole("button", { name: "Wave discovery sort: Balanced" })
    .click();
  await sortSheet.getByRole("button", { name: "Quality", exact: true }).click();
  await expect(sortSheet).not.toBeVisible();
  await expect(page).toHaveURL(/sort=QUALITY/);
  const selectedFilter = controls.getByRole("radio", { name: "REP 60+" });
  await selectedFilter.focus();
  await selectedFilter.press("Home");
  await expect(
    controls.getByRole("radio", { name: "All", exact: true })
  ).toBeFocused();
  await expect(
    controls.getByRole("radio", { name: "All", exact: true })
  ).toHaveAttribute("aria-checked", "true");
  await expect(page).not.toHaveURL(/filter=REP_60/);
  await expect(
    controls.getByRole("radio", { name: "All", exact: true })
  ).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalOverflow(page);

  // Home can bring the start fully into view on a touch layout.
  const visibleArrow = leftArrow.or(rightArrow).first();
  await visibleArrow.focus();
  await expect(visibleArrow).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expect(leftFade).toHaveCSS("opacity", "0");
  await expect(rightFade).toHaveCSS("opacity", "0");
  await expect(leftArrow).not.toBeVisible();
  await expect(rightArrow).not.toBeVisible();
  await expect(
    controls.getByRole("tab", { name: "Quality", exact: true })
  ).toBeFocused();
  await expect(scroller).toHaveCSS("scrollbar-width", "none");
  await expectNoHorizontalOverflow(page);
  await controls.screenshot({ path: testInfo.outputPath("controls-wide.png") });
});

async function installMainStageArtwork(page: Page) {
  const wave = {
    ...comingUpWave,
    is_private: false,
    is_dm_wave: false,
    pfp: loadingTestArtwork.image,
    description_drop: { contents: "Main Stage", media: [] },
    last_drop_time: 0,
    total_drops_count: 2,
  };
  const drop = {
    ...comingUpLeaderboard.drops[0],
    title: "Winning artwork",
    wave: comingUpWave,
    media: [
      {
        mime_type: "image/png",
        url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/discover/winner.png",
      },
    ],
    metadata: [],
  };
  const requests = { decisions: 0 };
  // Keep the fixture independent of refreshes on new blocks.
  await page.route("**/v1/status*", (route) =>
    route.fulfill({ json: { ready: false } })
  );
  await page.route("**/api/v2/waves?*", (route) =>
    route.fulfill({ json: { data: [wave], page: 1, count: 1, next: false } })
  );
  await page.route("**/api/v2/waves/*/decisions?*", (route) => {
    requests.decisions++;
    const winners = [{ place: 1, awards: [], drop }];
    return route.fulfill({
      json: {
        data: [{ decision_time: 1, winners }],
        page: 1,
        count: 1,
        next: false,
      },
    });
  });
  await page.route("**/_next/image?*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="blue"/></svg>',
    })
  );
  return { wave, drop, requests };
}

test("Discover keeps winning artwork on desktop refresh without requesting a winner @smoke @medium @large", async ({
  page,
  baseURL,
  browserName,
}) => {
  await installLocalCountryCheck(page, baseURL);
  await routeAppKitHostedReads(page);
  await installComingUpFixture(page);
  const start = Date.now();
  await page.clock.install();
  await page.clock.setFixedTime(new Date(start));
  const { wave, drop, requests } = await installMainStageArtwork(page);
  let waveRequests = 0;
  await page.route(`**/api/waves/${wave.id}`, (route) => {
    waveRequests++;
    const scope = { group: null };
    return route.fulfill({
      json: {
        ...wave,
        author: drop.author,
        visibility: { scope },
        participation: { scope },
        voting: { scope },
        chat: { scope },
        wave: { admin_group: scope, next_decision_time: null },
      },
    });
  });
  const panel = page.getByRole("tabpanel");
  const preview = panel.getByRole("button", { name: "Open preview image" });
  const desktopLink = panel.getByRole("link", { name: /^View wave / });
  await page.setViewportSize({ width: 1060, height: 900 });
  await page.goto("/discover", { waitUntil: "domcontentloaded" });
  await waitForRouteReady(page, { readySelector: '[role="tabpanel"]' });
  await expect(desktopLink).toHaveAttribute("href", "/waves/" + wave.id);
  await expect(preview).not.toBeAttached();
  expect([waveRequests, requests.decisions]).toEqual([0, 0]);

  await page.setViewportSize({ width: 390, height: 900 });
  await expect(preview).toHaveAccessibleDescription(drop.title);
  expect([waveRequests, requests.decisions]).toEqual([1, 1]);
  await page.clock.setFixedTime(new Date(start + 10 * 60_000));
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(desktopLink).toBeVisible();
  await expect(preview).toHaveAccessibleDescription(drop.title);
  await preview.click();
  const dialog = page.getByRole("dialog", { name: drop.title });
  await expect(dialog.getByText("coming-up-artist")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toBeFocused();
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForRouteReady(page, { readySelector: '[role="tabpanel"]' });
  await expect(desktopLink).toHaveAttribute("href", "/waves/" + wave.id);
  await expect(preview).toHaveAccessibleDescription(drop.title);
  await preview.click();
  await expect(dialog.getByText("coming-up-artist")).toBeVisible();
  expect([waveRequests, requests.decisions]).toEqual([1, 1]);

  await page.clock.setFixedTime(new Date(start + 15 * 60_000));
  await page.clock.fastForward(5 * 60_000);
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(preview).toBeFocused();
  await expect(preview).toBeDisabled();
  await expect(
    panel.getByRole("img", { name: /Coming Up fixture/ })
  ).toBeVisible();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(desktopLink).toBeFocused();
  await expect(preview).not.toBeAttached();
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForRouteReady(page, { readySelector: '[role="tabpanel"]' });
  await expect(
    panel.getByRole("img", { name: /Coming Up fixture/ })
  ).toBeVisible();
  await expect(preview).not.toBeAttached();
  expect([waveRequests, requests.decisions]).toEqual([1, 1]);
});

test("Active Votes shows the open wave count and every metric at responsive widths @smoke @medium @large", async ({
  page,
}, testInfo) => {
  const data = [0, 2, null, 1, null, 3].map((count, index) => ({
    voting_ends_at: null,
    next_decision_at: null,
    active_submission_count: count,
    wave: {
      id: `discover-layout-${index}`,
      name: `Community proposal ${index} with a long wave name`,
      pfp: "https://6529.io/discover-cover-fixture.png",
      creator: null,
      created_at: 0,
      last_drop_time: 0,
      has_competition: true,
      is_dm_wave: false,
      is_private: false,
      total_drops_count: 2,
      description_drop: {
        contents:
          "- **QUORUM Proposal Template** and [details](https://example.com)",
        media: [],
      },
      wave_score: { visibility_score: 100, hotness_score: 100 },
      wave_rep: { total_rep: index % 2 === 0 ? 1250 : -1250 },
    },
  }));
  await page.route("**/api/v2/waves/active-votes?*", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: { page: 1, next: false, count: data.length, data },
    })
  );
  await page.route("**/_next/image?*", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="92"><rect width="92" height="92" fill="#161616"/></svg>',
    })
  );
  await page.goto("/discover?view=active-votes", {
    waitUntil: "domcontentloaded",
  });
  const section = page
    .getByRole("region", { name: "Active Votes", exact: true })
    .last();
  const waveLink = { name: /^View wave Community proposal/ };
  const cards = section.getByRole("link", waveLink);
  const firstCover = section.getByRole("link", waveLink).first().locator("img");
  await expect(cards).toHaveCount(data.length);
  await expect(
    section.getByText("0 active submissions", { exact: true })
  ).toBeVisible();
  await expect(
    section.getByText("2 active submissions", { exact: true })
  ).toBeVisible();
  const countHeading = section.getByRole("heading", {
    name: "6 waves open for voting",
    exact: true,
    level: 1,
  });
  const subtitle = section.getByText(
    "Explore ongoing TDH votes. Voting eligibility depends on each wave’s rules.",
    { exact: true }
  );
  for (const width of [320, 390, 639, 640, 768, 1024, 1060, 1279, 1280, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expectNoHorizontalOverflow(page);
    await expect(countHeading).toBeVisible();
    await expect(countHeading.getByRole("button")).not.toBeAttached();
    await expect(subtitle).toBeVisible();
    await expect
      .poll(async () => {
        const [title, note, card] = await Promise.all([
          countHeading.boundingBox(),
          subtitle.boundingBox(),
          cards.first().boundingBox(),
        ]);
        if (!title || !note || !card) return false;
        return (
          note.y >= title.y + title.height && note.y + note.height <= card.y
        );
      })
      .toBe(true);
    const thumbnailWidth = width === 320 ? "50px" : "62px";
    await expect(firstCover).toHaveCSS(
      "width",
      width < 640 ? thumbnailWidth : "96px"
    );
    if (width >= 640) {
      await expect
        .poll(() =>
          cards.evaluateAll((elements) => {
            const tops = elements.map((el) => el.getBoundingClientRect().top);
            return tops.filter((top) => top === tops[0]).length;
          })
        )
        .toBe(width >= 1280 ? 3 : 2);
    }

    for (const card of await cards.all()) {
      await expect(
        card.getByText("QUORUM Proposal Template and details", {
          exact: true,
        })
      ).toBeVisible();
      const layout = await card.evaluate((element) => {
        const cover = element.querySelector("img")!;
        const metrics = element.querySelector(".explore-wave-card-metrics")!;
        return {
          card: element.getBoundingClientRect().toJSON(),
          cover: cover.getBoundingClientRect().toJSON(),
          metrics: Array.from(
            metrics.querySelectorAll("[aria-label]"),
            (metric) => ({
              box: metric.getBoundingClientRect().toJSON(),
              icon: metric
                .querySelector("svg")!
                .getBoundingClientRect()
                .toJSON(),
              label: metric.children[1]!.getBoundingClientRect().toJSON(),
              value: metric.children[2]!.getBoundingClientRect().toJSON(),
              clipped: metric.scrollWidth > metric.clientWidth,
            })
          ),
        };
      });
      if (width < 640) {
        expect(layout.cover.height).toBe(layout.cover.width);
        expect(layout.cover.left).toBeGreaterThan(layout.card.left);
      } else {
        expect(layout.cover.width).toBe(96);
        expect(layout.cover.height).toBeCloseTo(layout.card.height, 1);
        expect(layout.cover.left).toBeCloseTo(layout.card.left, 1);
        expect(layout.cover.top).toBeCloseTo(layout.card.top, 1);
        expect(layout.cover.bottom).toBeCloseTo(layout.card.bottom, 1);
      }
      expect(layout.metrics).toHaveLength(3);
      for (const metric of layout.metrics) {
        expect(metric.clipped).toBe(false);
        const iconCenter = metric.icon.top + metric.icon.height / 2;
        for (const text of [metric.label, metric.value]) {
          expect(
            Math.abs(iconCenter - (text.top + text.height / 2))
          ).toBeLessThanOrEqual(0.5);
        }
        if (width < 640) {
          expect(metric.box.top).toBeGreaterThan(layout.cover.bottom);
          expect(metric.box.left).toBeGreaterThanOrEqual(layout.card.left + 8);
          expect(metric.box.right).toBeLessThanOrEqual(layout.card.right - 8);
          expect(metric.box.bottom).toBeLessThanOrEqual(
            layout.card.bottom - 10
          );
        } else {
          expect(metric.box.left).toBeGreaterThan(layout.cover.right);
          expect(metric.box.right).toBeLessThanOrEqual(layout.card.right - 12);
          expect(metric.box.bottom).toBeLessThanOrEqual(
            layout.card.bottom - 12
          );
        }
      }
      if (width === 1440) {
        expect(
          new Set(layout.metrics.map((metric) => metric.box.top)).size
        ).toBe(1);
        expect(layout.card.height).toBe(116);
      }
    }
    if ([390, 1279, 1280, 1440].includes(width)) {
      await page.screenshot({
        path: testInfo.outputPath(`active-votes-${width}.png`),
      });
    }
  }
  const restingShadow = await cards
    .first()
    .evaluate((element) => getComputedStyle(element).boxShadow);
  await cards.first().focus();
  await expect(cards.first()).toBeFocused();
  await expect(cards.first()).not.toHaveCSS("box-shadow", "none");
  await expect
    .poll(() =>
      cards.first().evaluate((element) => getComputedStyle(element).boxShadow)
    )
    .not.toBe(restingShadow);
  await cards.first().hover();
  await expect(cards.first()).toHaveCSS("transform", "none");
  await expect(cards.first().getByRole("img")).toHaveCSS("transform", "none");
  await expect(cards.first()).toHaveAttribute(
    "href",
    "/waves/discover-layout-0"
  );
});

test.describe("Localized Wave cards", () => {
  test.use({ locale: "de-DE" });

  test("keeps all scores visible after opening them at 320px with 200% text @smoke @medium @large", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await installComingUpFixture(page);
    await installCompletedMintStatus(page);
    const data = [
      { name: "Atlas", rep: 2_100_001 },
      { name: "Orion", rep: 273_456 },
    ].map(({ name, rep }) => ({
      id: `wave-scores-${name}`,
      name,
      description_drop: { contents: name, media: [] },
      last_drop_time: Date.now(),
      total_drops_count: 104472,
      wave_score: { visibility_score: 97, hotness_score: 99 },
      wave_rep: { total_rep: rep },
    }));
    await page.route("**/api/v2/waves?*", (route) =>
      route.fulfill({
        json: { count: data.length, page: 1, next: false, data },
      })
    );
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const atlas = page.getByRole("link", {
      name: "Wave öffnen Atlas",
      exact: true,
    });
    const orion = page.getByRole("link", {
      name: /^Wave Orion ansehen\..*Wave-REP positiv 273\.456$/,
    });
    await expect(atlas).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(atlas).toHaveAccessibleDescription(
      /Wave-REP positiv 2\.100\.001/
    );
    const scores = page.getByRole("button", { name: "Werte", exact: true });
    await expect(scores).toHaveAttribute("aria-pressed", "false");
    await scores.click();
    await expect(scores).toHaveAttribute("aria-pressed", "true");
    await expect(atlas.getByText("+2.100.001", { exact: true })).toBeVisible();
    await expect(orion.getByText("+273.456", { exact: true })).toBeVisible();
    await expect(orion.getByText("+273.456", { exact: true })).toHaveCSS(
      "overflow-wrap",
      "anywhere"
    );
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    for (const card of [atlas, orion]) {
      const metrics = await card.evaluate((link) => {
        const bounds = link.getBoundingClientRect();
        return Array.from(
          link.querySelectorAll(".explore-wave-card-metrics [aria-label]"),
          (metric) => {
            const range = document.createRange();
            range.selectNodeContents(metric);
            const rect = range.getBoundingClientRect();
            return {
              name: metric.getAttribute("aria-label"),
              width: rect.width,
              clearance: Math.min(
                rect.left - bounds.left,
                bounds.right - rect.right,
                rect.top - bounds.top,
                bounds.bottom - rect.bottom
              ),
            };
          }
        );
      });
      expect(metrics).toHaveLength(3);
      for (const metric of metrics) {
        expect(metric.width).toBeGreaterThan(0);
        expect(
          metric.clearance,
          metric.name ?? "Wave score"
        ).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

test.describe("Home Page @smoke @medium @large", () => {
  test.beforeEach(async ({ page }) => {
    // Layout and hover assertions must not depend on a live voting round.
    await installComingUpFixture(page);
    await installCompletedMintStatus(page);
    await page.route(comingUpLeaderboardPattern, (route) =>
      route.fulfill({ json: comingUpLeaderboard })
    );
  });

  async function openHomePage(page: Page) {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
  }

  function homeWaves(page: Page) {
    return page
      .getByRole("heading", { name: "Tired of bot replies?", level: 2 })
      .locator('xpath=ancestor::section[@data-home-section="Explore waves"]');
  }

  test("hero keeps the approved copy and actions in a responsive typography layout @smoke", async ({
    page,
  }, testInfo) => {
    await openHomePage(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    const hero = page
      .getByRole("main")
      .first()
      .locator('[data-home-section="Introduction"]');
    const heading = hero.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText(
      "A peer-to-peer protocol for network organizations"
    );
    await expect(
      hero.getByText(
        "Decentralized, permissionless, and global. Anyone can fund, build, and coordinate network-scaled organizations or public goods."
      )
    ).toBeVisible();
    const actions = page
      .getByRole("region", { name: "New to 6529" })
      .getByRole("button")
      .or(page.getByRole("region", { name: "New to 6529" }).getByRole("link"));
    await expect(actions).toHaveText(["Connect wallet", "Start here"]);
    await expect(actions.last()).toHaveAttribute("href", "/join-6529");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const textBox = await heading.boundingBox();
      const heroBox = await hero.boundingBox();
      if (!textBox || !heroBox) throw new Error("Hero must be visible");
      expect(textBox.x).toBeGreaterThanOrEqual(heroBox.x);
      expect(textBox.x + textBox.width).toBeLessThanOrEqual(
        heroBox.x + heroBox.width
      );
      await expect(
        page
          .getByRole("main")
          .first()
          .locator('[data-home-section="Introduction"] img')
      ).toHaveCount(0);
      await expect(heading).toHaveCSS("font-family", /Montserrat/);
      for (const action of await actions.all()) {
        await expect(action).toBeVisible();
        const actionBox = await action.boundingBox();
        if (!actionBox) throw new Error("Hero action must be visible");
        expect(actionBox.y).toBeGreaterThan(textBox.y + textBox.height);
        if (width < 768) expect(actionBox.height).toBeGreaterThanOrEqual(48);
      }
      await expect(actions.first()).toHaveCSS("transition-property", "none");
      await hero.screenshot({ path: testInfo.outputPath(`hero-${width}.png`) });
      await expectNoHorizontalOverflow(page);
    }

    if (isDesktopWebProject(testInfo.project.name)) {
      const language = page
        .getByRole("group", { name: "Primary sidebar" })
        .getByRole("button", { name: /^Language\b/ });
      const choices = page.getByRole("listbox");
      await language.click();
      await choices
        .getByRole("option", { name: "English (UK)", exact: true })
        .click();
      await expect(heading).toHaveText(
        "A peer-to-peer protocol for network organisations",
        { timeout: RESPONSE_TIMEOUT_MS }
      );
      await expect(language).toHaveAccessibleName("Language English (UK) Beta");
      await language.click();
      await choices
        .getByRole("option", { name: "English (US)", exact: true })
        .click();
      await expect(heading).toHaveText(
        "A peer-to-peer protocol for network organizations"
      );
      await expect(language).toHaveAccessibleName("Language English (US) Beta");
    }
  });

  test("How to start keeps its actions accessible across screen sizes @smoke", async ({
    page,
  }, testInfo) => {
    await openHomePage(page);
    const start = page.getByRole("region", {
      name: "How to start",
      exact: true,
    });
    await expect(start).toBeVisible();
    await expect(
      start.getByText("Four steps into 6529.", { exact: true })
    ).toBeVisible();
    for (const [name, href] of [
      ["Create profile", "/join-6529#join-step-profile"],
      ["Join a Wave", "/waves"],
      ["Hold Meme Cards", "/the-memes"],
      ["submit your own art", "/about/apply"],
      ["Read the full guide", "/join-6529"],
    ] as const) {
      await expect(
        start.getByRole("link", { name, exact: true })
      ).toHaveAttribute("href", href);
    }
    const actions = page
      .getByRole("region", { name: "How to start", exact: true })
      .getByRole("heading", { level: 3 })
      .getByRole("link")
      .or(
        page
          .getByRole("region", { name: "How to start", exact: true })
          .getByRole("heading", { level: 3 })
          .getByRole("button")
      );
    await expect(actions).toHaveText([
      "Connect wallet",
      "Create profile",
      "Join a Wave",
    ]);
    await expect(
      start.getByRole("heading", { name: "Collect or create" })
    ).toBeVisible();
    await expect(
      start.getByRole("link", { name: "Collect or create", exact: true })
    ).toHaveCount(0);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1100 });
      for (const action of await actions.all()) {
        await action.focus();
        await expect(action).toBeFocused();
        const target = await action.boundingBox();
        expect(target!.height).toBeGreaterThanOrEqual(40);
      }
      // Step 4 uses inline sentence links, not separate button-sized actions.
      for (const name of ["Hold Meme Cards", "submit your own art"]) {
        const link = start.getByRole("link", { name, exact: true });
        await link.focus();
        await expect(link).toBeFocused();
        await expect(link).not.toHaveCSS("box-shadow", "none");
      }
      const boxes = await start
        .getByRole("listitem")
        .evaluateAll((items) =>
          items.map((item) => item.getBoundingClientRect().toJSON())
        );
      for (let index = 1; index < boxes.length; index++) {
        if (width < 768)
          expect(boxes[index]!.top).toBeGreaterThan(boxes[index - 1]!.bottom);
        else expect(boxes[index]!.top).toBeCloseTo(boxes[0]!.top, 0);
      }
      await expectNoHorizontalOverflow(page);
      if (width === 390 || width === 1440) {
        await start.screenshot({
          path: testInfo.outputPath(`how-to-start-${width}.png`),
        });
      }
    }
    await Promise.all([
      page.waitForURL(/\/about\/apply$/, { waitUntil: "domcontentloaded" }),
      start
        .getByRole("link", { name: "submit your own art", exact: true })
        .click(),
    ]);
    await expect(
      page.getByRole("heading", { name: "Apply", exact: true, level: 1 })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Seeking a Nomination (New Artists)",
        exact: true,
      })
    ).toBeVisible();
  });

  test("homepage winner preview stays separate from the Wave link and reuses Coming up", async ({
    page,
  }) => {
    // Keep an active mint so Latest Drop never requests a post-mint refresh.
    await installActiveMintStatus(page);
    const { wave, drop, requests } = await installMainStageArtwork(page);
    await page.route(`**/api/waves/${wave.id}`, (route) =>
      route.fulfill({ status: 404, json: { error: "No Wave details" } })
    );
    await openHomePage(page);
    const section = homeWaves(page);
    const link = section.getByRole("link", { name: /^(?:View|Open) wave / });
    const preview = section.getByRole("button", { name: "Open preview image" });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await link.scrollIntoViewIfNeeded();
      await expect(link).toHaveAttribute("href", "/waves/" + wave.id);
      await expect(link).toHaveAccessibleName(
        width < 640 ? /^Open wave / : /^View wave /
      );
      await expect(preview).toHaveAccessibleDescription(drop.title);
      await expect(link.getByRole("button")).not.toBeAttached();
      await preview.click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("heading", { name: drop.title })
      ).toBeFocused();
      await expect(dialog.getByText("coming-up-artist")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(preview).toBeFocused();
      await expect(page).toHaveURL(/\/$/);
    }
    expect(requests.decisions).toBe(1);
  });

  test("homepage wave cards match Discover on mobile and desktop", async ({
    page,
    browserName,
  }, testInfo) => {
    const waves = Array.from({ length: 6 }, (_, i) => ({
      ...comingUpWave,
      id: `home-wave-${i}`,
      name: `Wave ${i + 1}`,
      pfp: loadingTestArtwork.image,
      is_private: false,
      is_dm_wave: false,
      last_drop_time: 0,
      total_drops_count: 104390,
      description_drop: {
        contents: `Original description ${i + 1}`,
        media: [],
      },
      wave_score: { visibility_score: 97, hotness_score: 89 },
      wave_rep: { total_rep: 2110529 },
    }));
    const requests: { sort: string | null; size: string | null }[] = [];
    await page.route("**/api/v2/waves?*", (route) => {
      const { searchParams } = new URL(route.request().url());
      const size = searchParams.get("page_size");
      const sort = searchParams.get("score_sort");
      // The app shell can also request its own highly rated sidebar list.
      if (
        sort === "QUALITY" &&
        size === "10" &&
        searchParams.get("direct_message") === "false"
      )
        return route.fallback();
      requests.push({ sort, size });
      return route.fulfill({
        json: { page: 1, next: false, count: waves.length, data: waves },
      });
    });
    // The lower half of this same-origin image sets the text area's tint.
    await page.route("**/_next/image?*", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path fill="blue" d="M0 0h32v16H0z"/><path fill="red" d="M0 16h32v16H0z"/></svg>',
      })
    );
    await page.setViewportSize({ width: 390, height: 1000 });
    await openHomePage(page);
    const section = homeWaves(page);
    const waveLinks = { name: /^(?:View|Open) wave / };
    const cards = section.getByRole("link", waveLinks);
    await expect(cards).toHaveCount(6, { timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      section.getByRole("heading", { name: "Tired of bot replies?", level: 2 })
    ).toBeVisible();
    await expect(
      section.getByRole("link", { name: "View all" })
    ).toHaveAttribute("href", "/waves");
    const scores = section.getByRole("button", { name: "Scores" });
    for (const width of [320, 390, 639, 640, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const mobile = width < 640;
      await expect(cards.first()).toHaveAccessibleName(
        mobile ? /^Open wave / : /^View wave /
      );
      await expect(cards).toHaveCount(6);
      await expectNoHorizontalOverflow(page);
      await expect(
        section.getByRole("heading", { name: "Active discussions", level: 3 })
      ).toHaveCount(mobile ? 1 : 0);
      if (mobile) {
        await expect(
          cards.first().getByText("Open wave", { exact: true })
        ).toBeVisible();
        await expect(scores).toHaveAttribute("aria-pressed", "false");
        await scores.click();
        await expect(scores).toHaveAttribute("aria-pressed", "true");
      } else {
        await expect(scores).not.toBeAttached();
      }
      for (const [i, card] of (await cards.all()).entries()) {
        await expect(card).toHaveAttribute("href", "/waves/home-wave-" + i);
        await expect(card).toContainText("104,390 drops");
        await expect(
          card.getByText("+2,110,529", { exact: true })
        ).toBeVisible();
        const description = section
          .getByRole("link", waveLinks)
          .nth(i)
          .locator(".tw-line-clamp-1, .tw-line-clamp-2")
          .filter({ hasText: "Original description " + (i + 1) });
        await expect(description).toHaveCSS(
          "-webkit-line-clamp",
          mobile && i > 0 ? "1" : "2"
        );
        await card.scrollIntoViewIfNeeded();
        const image = section.getByAltText(`Wave ${i + 1} cover`, {
          exact: true,
        });
        await expect(image).toBeVisible();
        // Measure the frame and link together. Hover can zoom the image inside it.
        const { cover, box } = await card.evaluate(
          (link, row) => {
            const frame = row
              ? link.firstElementChild
              : link.previousElementSibling;
            if (!frame) throw new Error("Missing Wave cover");
            return {
              cover: frame.getBoundingClientRect().toJSON(),
              box: link.getBoundingClientRect().toJSON(),
            };
          },
          mobile && i > 0
        );
        if (mobile && i > 0) {
          expect(cover.width).toBeLessThanOrEqual(68);
          expect(cover.width).toBeCloseTo(cover.height, 0);
          expect(cover.x).toBeCloseTo(box.x, 0);
          continue;
        }
        expect(cover.width).toBeCloseTo(box.width, 0);
        expect(cover.y).toBeCloseTo(box.y, 0);
        if (mobile) {
          expect(cover.height).toBeGreaterThanOrEqual(192);
          continue;
        }
        await expect
          .poll(() =>
            card.evaluate((el) =>
              getComputedStyle(el.lastElementChild!)
                .getPropertyValue("--card-tint")
                .trim()
            )
          )
          .toBe("58 19 22");
        const layout = await card.evaluate((element) => {
          const details = element.lastElementChild!;
          const metrics = details.querySelector(".explore-wave-card-metrics")!;
          return {
            title: details.firstElementChild!.getBoundingClientRect().toJSON(),
            activity: details.children[1]!.getBoundingClientRect().toJSON(),
            description: details
              .querySelector(".tw-line-clamp-2")!
              .getBoundingClientRect()
              .toJSON(),
            metrics: metrics.getBoundingClientRect().toJSON(),
            gradient: getComputedStyle(details).backgroundImage,
          };
        });
        expect(layout.gradient).toContain("rgb(58, 19, 22) calc(100% - 100px)");
        expect(layout.gradient).toContain(
          "rgba(58, 19, 22, 0.8) calc(100% - 64px)"
        );
        expect(cover.height).toBeCloseTo(box.height - 111, 0);
        expect(layout.activity.top).toBeGreaterThanOrEqual(layout.title.bottom);
        expect(layout.description.top).toBeGreaterThanOrEqual(
          layout.activity.bottom
        );
        expect(layout.metrics.top).toBeGreaterThanOrEqual(
          layout.description.bottom
        );
        expect(layout.metrics.bottom).toBeLessThan(box.y + box.height);
      }
      if (mobile) await scores.click();
      if (width === 390 || width === 1440) {
        await section.screenshot({
          path: testInfo.outputPath(`wave-cards-${width}.png`),
        });
      }
    }
    await section.getByRole("link", { name: "View all" }).focus();
    await page.keyboard.press("Tab");
    // WebKit can skip links during Tab navigation. Check the focus ring there too.
    if (browserName === "webkit") await cards.first().focus();
    await expect(cards.first()).toBeFocused();
    expect(
      await cards
        .first()
        .evaluate((el) => getComputedStyle(el, "::after").boxShadow)
    ).not.toBe("none");
    expect(requests).toEqual([{ sort: "BALANCED", size: "6" }]);
  });

  test("Discover keeps artwork overlays and descriptions at every breakpoint", async ({
    page,
  }, testInfo) => {
    await page.route("**/_next/image?*", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="blue"/></svg>',
      })
    );
    await page.setViewportSize({ width: 768, height: 1000 });
    await page.goto("/discover", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const panel = page.getByRole("tabpanel");
    const waveLink = { name: /^(?:View|Open) wave / };
    const firstCard = panel.getByRole("link", waveLink).first();
    await expect(firstCard).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const originalName = await firstCard.getAttribute("aria-label");
    const originalHref = await firstCard.getAttribute("href");
    const coverAlt = await panel
      .getByRole("link", waveLink)
      .first()
      .locator("..")
      .getByRole("img")
      .first()
      .getAttribute("alt");
    const description = panel
      .getByRole("link", waveLink)
      .first()
      .locator(".tw-line-clamp-2");
    const originalDescription = await description.innerText();
    if (!originalName || !originalHref || !coverAlt || !originalDescription)
      throw new Error("Missing first discovery card details");
    for (const width of [320, 390, 639]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(firstCard).toHaveAccessibleName(/^Open wave .+/);
      await expect(firstCard).toHaveAttribute("href", originalHref);
      await expect(
        firstCard.getByText("Open wave", { exact: true })
      ).toBeVisible();
      await expect(description).toHaveText(originalDescription);
      await expect(description).toHaveCSS("-webkit-line-clamp", "2");
      const cover = panel.getByAltText(coverAlt, { exact: true }).first();
      await expect(cover).toBeVisible();
      await expect(cover).toHaveCSS("object-fit", "cover");
      const artwork = await cover.boundingBox();
      const bounds = await firstCard.boundingBox();
      if (!artwork || !bounds)
        throw new Error("Missing featured artwork or link");
      expect(artwork.width).toBeCloseTo(bounds.width, 0);
      expect(artwork.height).toBeGreaterThan(0);
      expect(artwork.y).toBeCloseTo(bounds.y, 0);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      const gradient = await panel
        .getByRole("link", waveLink)
        .first()
        .locator(":scope > span")
        .first()
        .evaluate(
          (element) => getComputedStyle(element, "::before").backgroundImage
        );
      expect(gradient).toContain("linear-gradient");
      await expectNoHorizontalOverflow(page);
      if (width === 390)
        await page.screenshot({
          path: testInfo.outputPath("discover-cards-390.png"),
        });
    }
    for (const width of [640, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(firstCard).toHaveAttribute("aria-label", originalName);
      await expect(description).toHaveText(originalDescription);
      await firstCard.scrollIntoViewIfNeeded();
      await expectNoHorizontalOverflow(page);
      await expect(firstCard).toHaveAttribute("href", originalHref);
      await expect
        .poll(() =>
          firstCard.evaluate((card) =>
            getComputedStyle(card.lastElementChild!)
              .getPropertyValue("--card-tint")
              .trim()
          )
        )
        .toBe("19 19 58");
      const layout = await firstCard.evaluate((card) => {
        const cover = card.previousElementSibling!;
        const details = card.lastElementChild!;
        return {
          card: card.getBoundingClientRect().toJSON(),
          cover: cover.getBoundingClientRect().toJSON(),
          details: details.getBoundingClientRect().toJSON(),
          metrics: details
            .querySelector(".explore-wave-card-metrics")!
            .getBoundingClientRect()
            .toJSON(),
          gradient: getComputedStyle(details).backgroundImage,
        };
      });
      expect(layout.card.right).toBeLessThanOrEqual(width);
      expect(layout.card.left).toBeGreaterThanOrEqual(0);
      expect(layout.cover.width).toBeCloseTo(layout.card.width, 0);
      expect(layout.cover.top).toBeCloseTo(layout.card.top, 0);
      expect(layout.cover.left).toBeCloseTo(layout.card.left, 0);
      expect(layout.cover.bottom).toBeCloseTo(layout.card.bottom - 111, 0);
      expect(layout.card.height).toBeCloseTo(width === 1440 ? 355 : 308, 0);
      expect(layout.cover.bottom).toBeGreaterThan(layout.details.top);
      expect(layout.details.top).toBeGreaterThan(layout.card.top);
      expect(layout.metrics.bottom).toBeLessThan(layout.card.bottom);
      expect(layout.gradient).toContain("rgb(19, 19, 58) calc(100% - 100px)");
      if (width === 1440) {
        await page.screenshot({
          path: testInfo.outputPath(`discover-cards-${width}.png`),
        });
      }
    }
    await firstCard.focus();
    await expect(firstCard).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await firstCard.hover();
    expect(
      await firstCard.evaluate((card) => getComputedStyle(card).transform)
    ).toBe("none");
    await Promise.all([
      page.waitForURL(new RegExp(originalHref.replaceAll("/", "\\/")), {
        waitUntil: "domcontentloaded",
      }),
      firstCard.press("Enter"),
    ]);
  });

  test("should display the home landing content", async ({
    page,
  }, testInfo) => {
    await openHomePage(page);
    // Prod serves "6529.io"; staging serves "6529 Staging".
    await expect(page).toHaveTitle(/^6529(\.io| Staging)$/);
    await expectNoHorizontalOverflow(page);

    await expect(page.getByText(/^(Latest|Next) Drop$/)).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "A peer-to-peer protocol for network organizations",
      })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "6529 is a network society",
      })
    ).toBeVisible();

    const waveLink = page
      .getByRole("link", { name: /^(?:View|Open) wave / })
      .first();
    await expect(waveLink).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });

    const comingUp = page.getByRole("region", {
      name: "Coming up",
      exact: true,
    });
    await expect(comingUp).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const isNarrowViewport = await page.evaluate(() => innerWidth < 768);
    const viewportWidth = await page.evaluate(() => innerWidth);
    const sectionTitleSize = isNarrowViewport ? "28px" : "38px";
    await expect(page.getByText(/^(Latest|Next) Drop$/)).toHaveCSS(
      "font-size",
      viewportWidth < 768 ? "28px" : "38px"
    );
    await expect(page.getByText(/^(Latest|Next) Drop$/)).toHaveCSS(
      "margin-bottom",
      viewportWidth < 768 ? "28px" : "32px"
    );
    // Both section actions belong in the header and must leave the title clear.
    for (const section of [comingUp, homeWaves(page)]) {
      await expect(
        section.getByRole("link", { name: "View all", exact: true })
      ).toHaveCount(1);
      await expect(section.getByRole("heading", { level: 2 })).toHaveCSS(
        "font-size",
        sectionTitleSize
      );
      const subtitle = section
        .getByRole("heading", { level: 2 })
        .locator("xpath=following-sibling::p");
      await expect(subtitle).toHaveCSS(
        "font-size",
        isNarrowViewport ? "14px" : "15px"
      );
      await expect(subtitle).toHaveCSS("margin-top", "12px");
      await expect(
        section.getByRole("heading", { level: 2 }).locator("../..")
      ).toHaveCSS("margin-bottom", isNarrowViewport ? "28px" : "32px");
      expect(
        await section.evaluate((section) => {
          const heading = section.querySelector("h2");
          const link = section.querySelector('[data-home-action="View all"]');
          if (!heading || !link) return false;
          if (link.parentElement !== heading.parentElement?.parentElement)
            return false;
          const range = document.createRange();
          range.selectNodeContents(heading);
          const linkBox = link.getBoundingClientRect();
          return Array.from(range.getClientRects()).every(
            (textBox) =>
              textBox.right <= linkBox.left ||
              textBox.bottom <= linkBox.top ||
              textBox.left >= linkBox.right ||
              textBox.top >= linkBox.bottom
          );
        })
      ).toBe(true);

      if (isNarrowViewport) {
        const linkGap = await section.evaluate((section) => {
          const subtitle = section.querySelector("p")!;
          const link = section.querySelector('[data-home-action="View all"]')!;
          return (
            link.getBoundingClientRect().top -
            subtitle.getBoundingClientRect().bottom
          );
        });
        // The approved mobile layout puts the text action below the subtitle.
        expect(linkGap).toBeGreaterThanOrEqual(12);
      }
    }

    if (isNarrowViewport) {
      const cards = comingUp.getByTestId("coming-up-cards");
      const layout = await cards.evaluate((element) => ({
        overflow: element.scrollWidth - element.clientWidth,
        boxes: Array.from(element.children, (card) =>
          card.getBoundingClientRect().toJSON()
        ),
      }));
      expect(layout.overflow).toBeLessThanOrEqual(1);
      for (let index = 1; index < layout.boxes.length; index++) {
        expect(
          layout.boxes[index]!.top - layout.boxes[index - 1]!.bottom
        ).toBeCloseTo(24, 0);
      }
    }

    const start = page.getByRole("region", {
      name: "How to start",
      exact: true,
    });
    await expect(start).toBeVisible();
    await expect(start.getByRole("listitem")).toHaveCount(4);
    await expect(
      start.getByRole("link", { name: "Create profile", exact: true })
    ).toHaveAttribute("href", "/join-6529#join-step-profile");
    const steps = await start
      .getByRole("listitem")
      .evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().toJSON())
      );
    for (let index = 1; index < steps.length; index++) {
      if (isNarrowViewport)
        expect(steps[index]!.top).toBeGreaterThan(steps[index - 1]!.bottom);
      else expect(steps[index]!.top).toBeCloseTo(steps[0]!.top, 0);
    }
    const guide = start.getByRole("link", {
      name: "Read the full guide",
      exact: true,
    });
    await guide.focus();
    await expect(guide).toBeFocused();
    await expect(guide).toHaveCSS(
      "min-height",
      isNarrowViewport ? "40px" : "32px"
    );

    const footer = page
      .getByRole("link", { name: "Terms of Service", exact: true })
      .locator("xpath=ancestor::footer");
    // The app shell uses bottom navigation in place of the web footer.
    if (isCapacitorSimulationProject(testInfo.project.name)) {
      await expect(footer).not.toBeAttached();
      const nav = page.getByRole("navigation", { name: "Primary navigation" });
      await expect(
        nav.getByRole("link", { name: "Home", exact: true })
      ).toHaveAttribute("href", "/");
      await expect(
        nav.getByRole("link", { name: "Discovery" })
      ).toHaveAttribute("href", "/discover");
      await expectNoHorizontalOverflow(page);
      return;
    }
    await footer.scrollIntoViewIfNeeded();
    await expect(
      footer.getByRole("link", { name: "Terms of Service" })
    ).toBeVisible();
    expect(
      await footer.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        const links = Array.from(element.querySelectorAll("a"), (link) =>
          link.getBoundingClientRect()
        );
        return links.every(
          (box, index) =>
            box.left >= bounds.left &&
            box.right <= bounds.right &&
            links
              .slice(index + 1)
              .every(
                (other) =>
                  box.right <= other.left ||
                  box.left >= other.right ||
                  box.bottom <= other.top ||
                  box.top >= other.bottom
              )
        );
      })
    ).toBe(true);
    await expectNoHorizontalOverflow(page);
  });

  test("keeps long countdowns readable in standard and compact homepage layouts", async ({
    page,
  }, testInfo) => {
    await openHomePage(page);
    if (isMobileWebProject(testInfo.project.name)) {
      await page.setViewportSize({ width: 320, height: 800 });
    }
    // Use the real component and app CSS with a deterministic duration. This
    // checks the longest timer layout independently of the live mint phase.
    const styles = await page
      .locator("head")
      .evaluate((head) =>
        Array.from(
          head.querySelectorAll('link[rel="stylesheet"]'),
          (link) => link.outerHTML
        ).join("")
      );
    const fixtureUrl = new URL("/__countdown-layout-fixture", page.url()).href;
    await page.route(fixtureUrl, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<html><head><meta name="viewport" content="width=device-width, initial-scale=1">${styles}</head><body>
        <main class="tailwind-scope" style="width:calc(100% - 64px);max-width:384px;margin:32px auto">
          <div id="countdown-fixture"></div>
        </main>
      </body></html>`,
      })
    );
    await page.goto(fixtureUrl);
    await loadLayoutFixture(
      page,
      `
          import { createElement } from 'react';
          import { createRoot } from 'react-dom/client';
          import Countdown from './components/home/now-minting/NowMintingCountdownActive';
          const root = createRoot(document.getElementById('countdown-fixture'));
          const countdown = {
              title: 'Phase 0 (Allowlist) Starts In',
              targetDate: Math.floor(Date.now() / 1000) + 12 * 86400 + 23 * 3600 + 59 * 60 + 59,
              showAllowlistInfo: true,
              showMintBtn: true,
              isActive: false
          };
          root.render(createElement(Countdown, { countdown }));
          globalThis.addEventListener('show-home-countdown', () => root.render(createElement(Countdown, { countdown, variant: 'home' })));
        `
    );
    const timer = page.getByRole("timer");
    await expect(timer).toHaveText(/^12d : 23h : 59m : \d{2}s$/);
    await expect(timer).toHaveCSS(
      "font-size",
      (await page.evaluate(() => innerWidth < 768)) ? "20px" : "24px"
    );
    await page.evaluate(() => document.fonts.ready);
    const bounds = await timer.evaluate((element) => ({
      timer: element.getBoundingClientRect().toJSON(),
      box: element
        .parentElement!.parentElement!.getBoundingClientRect()
        .toJSON(),
    }));
    expect(bounds.box.height).toBe(56);
    expect(bounds.timer.left).toBeGreaterThanOrEqual(bounds.box.left);
    expect(bounds.timer.right).toBeLessThanOrEqual(bounds.box.right);
    expect(bounds.timer.top).toBeGreaterThanOrEqual(bounds.box.top);
    expect(bounds.timer.bottom).toBeLessThanOrEqual(bounds.box.bottom);
    await expectNoHorizontalOverflow(page);
    const standardCardHeight = await timer.evaluate(
      (element) =>
        element.parentElement!.parentElement!.parentElement!.parentElement!.getBoundingClientRect()
          .height
    );
    await page.evaluate(() =>
      globalThis.dispatchEvent(new Event("show-home-countdown"))
    );
    if (isMobileWebProject(testInfo.project.name)) {
      // Match the narrow slot left by the homepage sidebar and card padding.
      await page.getByRole("main").evaluate((element) => {
        element.style.width = "calc(100% - 155px)";
      });
    }
    const phase = page.getByText("Phase 0 (Allowlist) Starts In", {
      exact: true,
    });
    const mint = page.getByRole("link", { name: "Mint", exact: true });
    await expect(phase).toBeVisible();
    await expect(page.getByText("Upcoming", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("img", {
        name: "The timer displays the current time remaining for a specific phase of the drop. Please refer to the distribution plan to check if you are in the allowlist.",
        exact: true,
      })
    ).toBeVisible();
    await expect(mint).toHaveAttribute("href", "/the-memes/mint");
    await expect(mint).toHaveCSS("border-radius", "8px");
    await expect(timer).toHaveText(/^12d : 23h : 59m : \d{2}s$/);
    const values = page.getByRole("timer").locator("[data-countdown-value]");
    await expect(values).toHaveCount(4);
    await expect(values.first()).toHaveCSS(
      "font-size",
      (await page.evaluate(() => innerWidth < 768)) ? "20px" : "24px"
    );
    await expect(values.first()).toHaveCSS("font-weight", "700");
    await expect(page.getByText("Starts In", { exact: true })).toHaveCount(0);
    const phaseBounds = await phase.boundingBox();
    const mintBounds = await mint.boundingBox();
    const compact = await timer.evaluate((element) => {
      const row = element.closest("[data-countdown-timing]")!;
      const box = element.closest("[data-home-countdown]")!;
      return {
        timer: element.getBoundingClientRect().toJSON(),
        row: row.getBoundingClientRect().toJSON(),
        rowBackground: getComputedStyle(row).backgroundColor,
        rowBorder: getComputedStyle(row).borderWidth,
        boxBorder: getComputedStyle(box).borderWidth,
        box: box.getBoundingClientRect().toJSON(),
        paddingX: Number.parseFloat(getComputedStyle(box).paddingLeft),
        paddingBottom: Number.parseFloat(getComputedStyle(box).paddingBottom),
        space: box.parentElement!.getBoundingClientRect().toJSON(),
      };
    });
    if (!phaseBounds || !mintBounds)
      throw new Error("Countdown controls must be visible");
    expect(phaseBounds.y + phaseBounds.height).toBeLessThanOrEqual(
      compact.row.top
    );
    expect(compact.timer.left).toBeGreaterThanOrEqual(
      compact.box.left + compact.paddingX
    );
    expect(compact.timer.right).toBeLessThanOrEqual(
      compact.box.right - compact.paddingX
    );
    expect(compact.timer.bottom).toBeLessThanOrEqual(
      compact.box.bottom - compact.paddingBottom
    );
    // The requested layout restores the complete heading above a dark timer row.
    expect(compact.rowBackground).toBe("rgb(19, 19, 22)");
    expect(compact.rowBorder).toBe("0px");
    expect(compact.boxBorder).toBe("0px");
    expect(compact.row.height).toBeGreaterThanOrEqual(48);
    expect(compact.timer.top).toBeGreaterThanOrEqual(compact.row.top + 12);
    expect(
      Math.abs(
        compact.timer.left +
          compact.timer.width / 2 -
          (compact.row.left + compact.row.width / 2)
      )
    ).toBeLessThanOrEqual(1);
    expect(mintBounds.y).toBeGreaterThanOrEqual(compact.box.bottom + 10);
    expect(mintBounds.height).toBe(44);
    if ((await page.evaluate(() => innerWidth)) >= 1024) {
      expect(compact.space.height).toBe(standardCardHeight);
    }
    await page
      .getByRole("main")
      .locator('[data-home-countdown] [data-tooltip-id="allowlist-info"]')
      .focus();
    await expect(page.getByRole("tooltip")).toContainText(
      "Please refer to the distribution plan to check if you are in the allowlist."
    );
    await mint.focus();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(
      page.getByRole("main").locator("[data-home-countdown] .tw-absolute")
    ).toHaveCSS("animation-name", "none");
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("countdown-days.png") });
    if (isMobileWebProject(testInfo.project.name)) {
      for (const width of [320, 390, 430]) {
        await page.setViewportSize({ width, height: 800 });
        const mobileLayout = await timer.evaluate((element) => {
          const box = element.closest("[data-home-countdown]")!;
          const phase = box.querySelector("[data-countdown-phase]")!;
          return {
            timer: element.getBoundingClientRect().toJSON(),
            box: box.getBoundingClientRect().toJSON(),
            phase: phase.getBoundingClientRect().toJSON(),
            badge: phase.nextElementSibling!.getBoundingClientRect().toJSON(),
            segments: Array.from(element.children, (segment) =>
              segment.getBoundingClientRect().toJSON()
            ),
          };
        });
        // The timer stays centered in its own row below the complete heading.
        expect(mobileLayout.timer.top).toBeGreaterThan(
          mobileLayout.phase.bottom
        );
        expect(
          Math.abs(
            mobileLayout.timer.left +
              mobileLayout.timer.width / 2 -
              (mobileLayout.box.left + mobileLayout.box.width / 2)
          )
        ).toBeLessThanOrEqual(1);
        expect(
          mobileLayout.badge.top >= mobileLayout.phase.bottom ||
            mobileLayout.badge.left >= mobileLayout.phase.right
        ).toBe(true);
        for (const segment of mobileLayout.segments) {
          expect(segment.left).toBeGreaterThanOrEqual(mobileLayout.timer.left);
          expect(segment.right).toBeLessThanOrEqual(mobileLayout.timer.right);
        }
        await expect(values.first()).toHaveCSS("font-size", "20px");
        if (width === 320) {
          // Four units form two balanced rows in the tightest content slot.
          expect(mobileLayout.segments[0]!.top).toBe(
            mobileLayout.segments[1]!.top
          );
          expect(mobileLayout.segments[2]!.top).toBe(
            mobileLayout.segments[3]!.top
          );
          expect(mobileLayout.segments[2]!.left).toBe(
            mobileLayout.segments[0]!.left
          );
        } else {
          expect(
            mobileLayout.segments.every(
              (segment) => segment.top === mobileLayout.segments[0]!.top
            )
          ).toBe(true);
        }
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(`countdown-days-${width}.png`),
        });
      }
    }
  });

  test("should expose the network health route", async ({ page }) => {
    await openHomePage(page);
    const healthLink = page.getByRole("link", {
      name: "Open network health dashboard",
    });

    await expect(healthLink).toBeVisible();
    await expect(healthLink).toHaveAttribute("href", "/network/health");
  });

  test("keeps homepage hover feedback subtle and respects reduced motion", async ({
    page,
  }, testInfo) => {
    await openHomePage(page);
    const waves = homeWaves(page);
    const waveLinks = { name: /^(?:View|Open) wave / };
    const waveLink = waves.getByRole("link", waveLinks).first();
    const card = waves.getByRole("link", waveLinks).first().locator("..");
    const cover = waves
      .getByRole("link", waveLinks)
      .first()
      .locator("..")
      .locator("img")
      .first();
    await expect(waveLink).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const comingUp = page.getByRole("region", {
      name: "Coming up",
      exact: true,
    });
    const viewAll = comingUp.getByRole("link", {
      name: "View all",
      exact: true,
    });
    const arrow = page
      .getByRole("region", { name: "Coming up", exact: true })
      .getByRole("link", { name: "View all", exact: true })
      .locator("svg");
    const secondaryActions = page
      .getByRole("link", { name: "Start here", exact: true })
      .or(page.getByRole("link", { name: "View all", exact: true }));
    await expect(secondaryActions).toHaveCount(3);
    const isNarrowViewport = await page.evaluate(() => innerWidth < 768);
    for (const action of await secondaryActions.all()) {
      const isViewAll =
        (await action.getAttribute("data-home-action")) === "View all";
      if (isViewAll) {
        await expect(action).toHaveCSS("border-width", "0px");
        await expect(action).toHaveCSS(
          "min-height",
          isNarrowViewport ? "40px" : "32px"
        );
      } else {
        await expect(action).toHaveCSS("border-width", "1px");
        await expect(action).toHaveCSS(
          "border-color",
          "rgba(255, 255, 255, 0.1)"
        );
      }
      await expect(action).toHaveCSS(
        "background-color",
        isViewAll ? "rgba(0, 0, 0, 0)" : "rgba(255, 255, 255, 0.07)"
      );
    }

    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (isDesktopWebProject(testInfo.project.name)) {
      const dropTitle = page
        .getByRole("main")
        .first()
        .locator("[data-home-drop]")
        .locator(
          '[data-home-action="Open artwork"], [data-home-action="Open drop"]'
        );
      await expect(dropTitle).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
      await dropTitle.hover();
      await expect(dropTitle).toHaveCSS("color", "rgb(206, 207, 212)");

      const comingUpTitle = comingUp.getByRole("link", {
        name: "Coming Up artwork 1",
        exact: true,
      });
      await comingUpTitle.hover();
      await expect(comingUpTitle).toHaveCSS("color", "rgb(206, 207, 212)");

      await card.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      await expect(card).toHaveCSS("transform", "none");
      const before = await card.boundingBox();
      await card.screenshot({
        path: testInfo.outputPath("wave-card-rest.png"),
      });
      await waveLink.hover();
      await expect(card).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -4)");
      await expect(card).toHaveCSS(
        "box-shadow",
        /rgba\(255, 255, 255, 0\.16\)/
      );
      await expect(cover).toHaveCSS(
        "transform",
        "matrix(1.06, 0, 0, 1.06, 0, 0)"
      );
      await expect(
        waves
          .getByRole("link", waveLinks)
          .first()
          .locator("span.tw-break-words.tw-font-semibold")
          .first()
      ).toHaveCSS("color", "rgb(255, 255, 255)");
      const after = await card.boundingBox();
      expect(after!.y).toBeCloseTo(before!.y - 4, 0);
      expect(after!.width).toBe(before!.width);
      expect(after!.height).toBe(before!.height);
      await card.screenshot({
        path: testInfo.outputPath("wave-card-hover.png"),
      });

      await viewAll.hover();
      await expect(arrow).toHaveCSS("transform", "matrix(1, 0, 0, 1, 2, 0)");

      for (const action of await secondaryActions.all()) {
        const isStartHere =
          (await action.getAttribute("data-home-action")) === "Get started";
        await action.hover();
        if (isStartHere) {
          await expect(action).toHaveCSS(
            "border-color",
            "rgba(255, 255, 255, 0.2)"
          );
          await expect(action).toHaveCSS(
            "background-color",
            "rgba(255, 255, 255, 0.1)"
          );
        } else {
          await expect(action).toHaveCSS("color", "rgb(255, 255, 255)");
          await expect(action).toHaveCSS(
            "text-decoration-color",
            "rgba(255, 255, 255, 0.6)"
          );
          await expect(action).toHaveCSS(
            "background-color",
            "rgba(0, 0, 0, 0)"
          );
        }
      }
    }

    await page.keyboard.press("Tab");
    await viewAll.focus();
    await expect(viewAll).toBeFocused();
    await expect(viewAll).not.toHaveCSS("box-shadow", "none");
    await expect(arrow).toHaveCSS("transform", "matrix(1, 0, 0, 1, 2, 0)");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(arrow).toHaveCSS("transform", "none");
    await expect(arrow).toHaveCSS("transition-property", "none");
    await expect(viewAll).toHaveCSS("transition-property", "none");
    if (isDesktopWebProject(testInfo.project.name)) {
      await waveLink.hover();
      await expect(card).toHaveCSS("transition-property", "none");
      await expect(card).toHaveCSS("transform", "none");
      await expect(cover).toHaveCSS("transform", "none");
      await expect(cover).toHaveCSS("transition-property", "none");
    } else {
      await expect(waveLink).toHaveCSS("transform", "none");
    }
    await expect(viewAll).not.toHaveCSS("box-shadow", "none");
    await expectNoHorizontalOverflow(page);
  });

  if (process.env["PLAYWRIGHT_ENV"] === "production") {
    test("does not render an environment badge in production", async ({
      page,
    }) => {
      await expect(page.locator('[aria-label^="Environment:"]')).toHaveCount(0);
    });
  }
});

test("mobile web starts with its header and full-width content before hydration @smoke @medium @large", async ({
  browser,
  browserName,
  baseURL,
  context: authenticatedContext,
}, testInfo) => {
  // Phone emulation supports Chromium/WebKit. Native simulations exercise a
  // different shell and Firefox has no supported mobile device context.
  test.skip(
    browserName === "firefox" ||
      (!isDesktopWebProject(testInfo.project.name) &&
        !isMobileWebProject(testInfo.project.name)),
    "Mobile browser startup contract"
  );
  if (!baseURL) throw new Error("The homepage test requires a base URL");
  // The PR smoke lane selects desktop Chromium. A separate phone context keeps
  // this mobile first-paint contract in that lane without expanding its pack.
  const context = await browser.newContext({
    ...devices[browserName === "webkit" ? "iPhone 14" : "Pixel 7"],
    baseURL,
    // Preserve fixture-seeded staging access without navigating or hydrating
    // before the first-paint assertions.
    storageState: await authenticatedContext.storageState(),
  });
  const guard = await installReadonlyMutationGuard(context, baseURL);
  const page = await context.newPage();
  const hydration = await gateSidebarHydration(page);
  const main = page.getByRole("main").first();
  const header = page.getByRole("banner");
  const sidebar = page.getByLabel("Primary sidebar", { exact: true });
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute(
      "data-small-web-startup",
      "true"
    );
    await expect(page.getByRole("main").first().locator("..")).toHaveAttribute(
      "data-small",
      "false"
    );
    await expect(header).toBeVisible();
    await expect(header).toHaveAttribute("aria-busy", "true");
    await expect(
      page.getByRole("status", { name: "Loading navigation…" })
    ).toBeVisible();
    await expect(
      header.getByRole("button", { name: "Open menu" })
    ).toBeDisabled();
    await expect(sidebar).toBeHidden();
    const initial = await main.boundingBox();
    expect(initial?.x).toBe(0);
    expect(initial?.width).toBe(await page.evaluate(() => innerWidth));
    await expectNoHorizontalOverflow(page);
    await hydration.waitForDownloads();
    hydration.release();
    await hydration.waitForReady();
    await expect(page.getByRole("main").first().locator("..")).toHaveAttribute(
      "data-small",
      "true"
    );
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-small-web-startup",
      "true"
    );
    await expect(header).toBeVisible();
    await expect(header).toHaveAttribute("aria-busy", "false");
    const environment = getAppEnvironment(page.url());
    if (environment.badge) {
      const badge = header.getByLabel(
        `Environment: ${environment.badge} (${environment.host})`,
        { exact: true }
      );
      await expect(badge).toHaveText(environment.badge);
      await expect(badge).not.toHaveCSS("position", "absolute");
      await expect(badge).toHaveAttribute("data-tooltip-id");
      const badgeBox = await badge.boundingBox();
      const logoBox = await header
        .getByRole("img", { name: "6529Seize" })
        .boundingBox();
      expect(badgeBox!.x).toBeGreaterThanOrEqual(logoBox!.x + logoBox!.width);
      expect(badgeBox!.y + badgeBox!.height / 2).toBeCloseTo(
        logoBox!.y + logoBox!.height / 2,
        0
      );
    }
    await expect(header.getByRole("status")).toHaveCount(0);
    await expect(
      header.getByRole("button", { name: "Open menu" })
    ).toBeEnabled();
    await expect(sidebar).toBeHidden();
    const hydrated = await main.boundingBox();
    expect(hydrated?.x).toBe(initial?.x);
    expect(hydrated?.width).toBe(initial?.width);
  } finally {
    hydration.release();
    await hydration.attachEvidence(testInfo);
    await context.close();
    guard.assertNoBlockedRequests();
  }
});

test("home hydrates cleanly with shell query links @smoke @medium @large", async ({
  page,
}) => {
  // The home shell starts without its query. Readers of `?view=`, `?drop=`
  // and `?serialNo=` render after hydration or inside their own boundaries,
  // so a URL carrying them must not produce a hydration mismatch.
  const hydrationErrors: string[] = [];
  const isHydrationError = (text: string) =>
    /hydrat|#418|#423|#425|did not match/i.test(text);
  page.on("console", (message) => {
    if (message.type() === "error" && isHydrationError(message.text())) {
      hydrationErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    if (isHydrationError(error.message)) hydrationErrors.push(error.message);
  });

  for (const search of [
    "?view=messages",
    "?view=waves",
    "?drop=00000000-0000-4000-8000-000000000001",
    "?serialNo=5",
  ]) {
    await page.goto(`/${search}`, { waitUntil: "load" });
    await waitForRouteReady(page);
    await expect(page.getByRole("main").first()).toBeVisible();
  }

  expect(hydrationErrors).toEqual([]);
});

test("homepage tracking follows nested scrolling and loaded sections @smoke @medium @large", async ({
  page,
}) => {
  // Exercise the production observer with real browser geometry, without
  // contacting Mixpanel or requiring production analytics configuration.
  const { seen, clicked } = await installSectionTrackingFixture(
    page,
    `
    <main aria-label="Homepage test" style="height:240px;overflow:auto">
      <section data-home-section="Introduction" style="height:180px">
        <h1>Introduction</h1>
      </section>
      <div style="height:700px"></div>
      <section aria-label="Loading section" style="height:180px">
        <button data-home-action="Open wave">Open wave</button>
      </section>
    </main>
  `,
    `
        import { observeHomepageSections, getHomepageClick } from './components/home/homepageTracking';
        const root = document.querySelector('main');
        observeHomepageSections(root, section => append('Sections seen', section), new Set());
        root.addEventListener('click', event => {
          const click = getHomepageClick(root, event.target);
          if (click) append('Actions clicked', click.section + ': ' + click.action);
        }, true);
        root.querySelector('button').addEventListener('click', event => event.stopPropagation());
      `
  );
  await expect(seen).toHaveText(["Introduction"]);
  const loading = page.getByRole("region", { name: "Loading section" });
  await loading.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Open wave", exact: true }).click();
  await expect(clicked).toHaveCount(0);
  await loading.evaluate((element) =>
    element.setAttribute("data-home-section", "Explore waves")
  );
  await expect(seen).toHaveText(["Introduction", "Explore waves"]);
  await page.getByRole("button", { name: "Open wave", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(clicked).toHaveText(["Explore waves: Open wave"]);
  await page
    .getByRole("heading", { name: "Introduction" })
    .scrollIntoViewIfNeeded();
  await expect(seen).toHaveText(["Introduction", "Explore waves"]);
});

test("collapsed sidebar fits full rows when a desktop update appears @smoke @medium @large", async ({
  page,
}, testInfo) => {
  // Mobile and native projects use different navigation shells.
  test.skip(
    !isDesktopWebProject(testInfo.project.name),
    "Desktop collapsed sidebar geometry"
  );
  await page.setViewportSize({ width: 1440, height: 600 });
  await seedSidebarCollapsedState(page, true);
  let releaseVersion!: () => void;
  const versionReady = new Promise<void>((resolve) => {
    releaseVersion = resolve;
  });
  await page.route("**/api/version", async (route) => {
    await versionReady;
    const currentOrder = Number(
      route.request().headers()["x-6529-client-release-order"] ?? "0"
    );
    await route.fulfill({
      json: { stale: true, announced_release_order: currentOrder + 1 },
    });
  });
  try {
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    const sidebar = page.getByLabel("Primary sidebar", { exact: true });
    const navigation = page
      .getByLabel("Primary sidebar", { exact: true })
      .locator("[data-sidebar-scroll]");
    const about = navigation.getByRole("button", {
      name: "About",
      exact: true,
    });
    const search = sidebar.getByRole("button", { name: "Search", exact: true });
    const share = sidebar.getByRole("button", { name: "Share this page" });
    const update = sidebar.getByRole("button", { name: "Update", exact: true });
    const account = page
      .getByLabel("Primary sidebar", { exact: true })
      .locator("[data-sidebar-account]");
    await expect(share).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const language = sidebar.getByRole("button", { name: /^Language\b/ });
    await expect(language).toBeInViewport({ ratio: 1 });
    // The footer picker still consumes one adaptive row above the profile.
    // Update should still reduce the row height from 46px.
    const transactionsRows = await navigation
      .getByRole("link", { name: "Transactions", exact: true })
      .count();
    const fullRowsHeight = 600 + 46 * (1 + transactionsRows);
    const shortHeight = 460 + 42 * transactionsRows;
    await page.setViewportSize({ width: 1440, height: fullRowsHeight });
    await expect(account).toHaveAttribute("data-sidebar-account", "signed-out");
    await expect(
      page
        .getByLabel("Primary sidebar", { exact: true })
        .locator("[data-sidebar-version-slot]")
    ).toBeHidden();
    await expect(about).toHaveCSS("height", "46px");
    const accountBeforeUpdate = await account.boundingBox();

    const initialVersionResponse = page.waitForResponse("**/api/version", {
      timeout: RESPONSE_TIMEOUT_MS,
    });
    releaseVersion();
    expect((await initialVersionResponse).ok()).toBe(true);
    await expect(update).toBeVisible();
    await expect
      .poll(async () => (await about.boundingBox())!.height)
      .toBeLessThan(46);
    const rowHeight = await about.evaluate(
      (node) => getComputedStyle(node).height
    );
    for (const control of [update, search, share]) {
      await expect(control).toHaveCSS("height", rowHeight);
    }
    const navBox = await navigation.boundingBox();
    const aboutBox = await about.boundingBox();
    expect(aboutBox!.y + aboutBox!.height).toBeLessThanOrEqual(
      navBox!.y + navBox!.height + 1
    );
    expect(await account.boundingBox()).toEqual(accountBeforeUpdate);

    await page.setViewportSize({ width: 1440, height: shortHeight });
    await expect(about).toHaveCSS("height", "42px");
    await expect(language).toBeInViewport({ ratio: 1 });
    await expect(update).toBeInViewport({ ratio: 1 });
    await expect(
      account.getByRole("button", { name: "Connect Wallet", exact: true })
    ).toBeInViewport({ ratio: 1 });
    await about.focus();
    await expect(about).toBeInViewport({ ratio: 1 });

    await page.setViewportSize({ width: 1440, height: fullRowsHeight });
    // A full document navigation restarts the provider. SSR sidebar visibility
    // is not evidence that its new version poll has completed.
    const nextVersionResponse = page.waitForResponse("**/api/version", {
      timeout: RESPONSE_TIMEOUT_MS,
    });
    await page.goto("/notifications", { waitUntil: "domcontentloaded" });
    expect((await nextVersionResponse).ok()).toBe(true);
    await expect(share).toHaveCount(0);
    await expect(update).toBeVisible();
    await expect(about).toHaveCSS("height", "46px");
  } finally {
    releaseVersion();
  }
});

test("desktop account updates do not move utilities, including in short expanded sidebars @smoke @medium @large", async ({
  page,
}, testInfo) => {
  // Mobile uses its own drawer; this checks persistent desktop sidebar geometry.
  test.skip(
    !isDesktopWebProject(testInfo.project.name),
    "Desktop sidebar geometry contract"
  );
  let releaseVersion!: () => void;
  const versionReady = new Promise<void>((resolve) => {
    releaseVersion = resolve;
  });
  await page.route("**/api/version", async (route) => {
    await versionReady;
    const currentOrder = Number(
      route.request().headers()["x-6529-client-release-order"] ?? "0"
    );
    await route.fulfill({
      json: { stale: true, announced_release_order: currentOrder + 1 },
    });
  });
  try {
    const response = await page.goto("/about", {
      waitUntil: "domcontentloaded",
    });
    const environment = getAppEnvironment(page.url());
    const serverHtml = await response!.text();
    if (environment.badge) {
      expect(serverHtml).toContain(
        `aria-label="Environment: ${environment.badge} (${environment.host})"`
      );
    } else {
      expect(serverHtml).not.toContain('aria-label="Environment:');
    }
    const sidebar = page.getByLabel("Primary sidebar", { exact: true });
    const search = sidebar.getByRole("button", {
      name: "Search",
      exact: true,
    });
    const account = page
      .getByLabel("Primary sidebar", { exact: true })
      .locator("[data-sidebar-account]");
    await expect(account).toHaveAttribute("data-sidebar-account", "signed-out");
    await expect(search).toBeVisible();
    await expectDesktopEnvironmentOverlay(page);
    const beforeSearch = await search.boundingBox();
    const beforeAccount = await account.boundingBox();
    expect(beforeSearch).not.toBeNull();
    expect(beforeAccount).not.toBeNull();
    // Search is usable even though update availability is unresolved.
    await search.click();
    await expect(
      page.getByRole("combobox", { name: "Search 6529", exact: true })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    releaseVersion();
    const update = sidebar.getByRole("button", {
      name: "Update",
      exact: true,
    });
    await expect(update).toBeVisible();
    const updateContent = sidebar
      .getByRole("button", { name: "Update", exact: true })
      .locator(":scope > div");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(updateContent).toHaveCSS("animation-duration", "0.125s");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(updateContent).toHaveCSS("animation-name", "none");
    await expect(updateContent).toHaveCSS("opacity", "1");
    expect(await search.boundingBox()).toEqual(beforeSearch);
    expect(await account.boundingBox()).toEqual(beforeAccount);
    await expect(
      page
        .getByLabel("Primary sidebar", { exact: true })
        .locator('[data-sidebar-section="utilities"]')
        .getByRole("button", { name: "Update", exact: true })
    ).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 460 });
    const sidebarToggle = sidebar.getByRole("button", {
      name: "Primary navigation",
      exact: true,
    });
    const logo = sidebar.getByRole("img", { name: "6529Seize" });
    await search.blur();
    await page.mouse.move(1000, 400);
    await expect(sidebarToggle).toHaveAttribute("aria-expanded", "false");
    await expect(sidebarToggle).toHaveCSS("opacity", "0");
    // Hovering a distant menu control reveals the header toggle too.
    await search.hover();
    await expect(sidebarToggle).toHaveCSS("opacity", "1");
    await search.focus();
    await page.mouse.move(1000, 400);
    await expect(search).toBeFocused();
    await expect(sidebarToggle).toHaveCSS("opacity", "0");
    await search.hover();
    const railBox = await sidebar.boundingBox();
    const toggleBox = await sidebarToggle.boundingBox();
    expect(railBox).not.toBeNull();
    expect(toggleBox).not.toBeNull();
    expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(
      railBox!.x + railBox!.width
    );
    expect(toggleBox!.width).toBe(20);
    expect(toggleBox!.y + toggleBox!.height / 2).toBeCloseTo(
      railBox!.y + railBox!.height / 2,
      0
    );
    const about = sidebar.getByRole("button", { name: "About", exact: true });
    for (const name of ["NFTs", "About"]) {
      const item = sidebar.getByRole("button", { name, exact: true });
      const indicator = sidebar
        .getByRole("button", { name, exact: true })
        .locator("[data-sidebar-submenu-indicator]");
      await expect(indicator).toBeVisible();
      const icon = sidebar
        .getByRole("button", { name, exact: true })
        .locator("svg")
        .first();
      const iconBounds = await icon.boundingBox();
      const indicatorBounds = await indicator.boundingBox();
      expect(iconBounds).not.toBeNull();
      expect(indicatorBounds).not.toBeNull();
      expect(indicatorBounds!.y + indicatorBounds!.height / 2).toBeCloseTo(
        iconBounds!.y + iconBounds!.height / 2,
        0
      );
      expect(
        indicatorBounds!.x - (iconBounds!.x + iconBounds!.width)
      ).toBeCloseTo(4, 0);
      await expect(indicator).toHaveCSS(
        "color",
        await icon.evaluate((element) => getComputedStyle(element).color)
      );
      await item.hover();
      await expect(indicator).toHaveCSS("color", "rgb(255, 255, 255)");
      await page.keyboard.press("Escape");
      await page.mouse.move(1000, 400);
    }
    await about.hover();
    await expect(
      page.getByRole("navigation", { name: "About sub-navigation" })
    ).toBeVisible();
    await expect(sidebarToggle).toBeHidden();
    await page.keyboard.press("Escape");
    await search.hover();
    await expect(sidebarToggle).toBeVisible();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await logo.hover();
    await expect(logo).not.toHaveCSS("box-shadow", "none");
    await expect(logo).not.toHaveCSS("transform", "none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(logo).toHaveCSS("transform", "none");
    await page.mouse.move(1000, 400);
    await sidebarToggle.focus();
    await expect(sidebarToggle).toHaveCSS("opacity", "1");
    await page.keyboard.press("Enter");
    await expect(sidebarToggle).toHaveAttribute("aria-expanded", "true");
    await expectDesktopEnvironmentOverlay(page);
    await expect(sidebarToggle).toHaveCSS("width", "20px");
    const expandedToggleBox = await sidebarToggle.boundingBox();
    expect(expandedToggleBox).not.toBeNull();
    expect(expandedToggleBox!.y + expandedToggleBox!.height / 2).toBeCloseTo(
      railBox!.y + railBox!.height / 2,
      0
    );
    const nav = sidebar.getByRole("navigation", {
      name: "Desktop navigation",
    });
    await nav.getByRole("button", { name: "About", exact: true }).click();
    await expect(search).toBeInViewport();
    await expect(update).toBeInViewport();
    await expect(account).toBeInViewport();
    const navigationBox = await page
      .getByLabel("Primary sidebar", { exact: true })
      .locator('[data-sidebar-scroll="true"]')
      .boundingBox();
    const utilitiesBox = await page
      .getByLabel("Primary sidebar", { exact: true })
      .locator('[data-sidebar-section="utilities"]')
      .boundingBox();
    expect(navigationBox).not.toBeNull();
    expect(utilitiesBox).not.toBeNull();
    expect(navigationBox!.y + navigationBox!.height).toBeLessThanOrEqual(
      utilitiesBox!.y + 1
    );
    await expectNoHorizontalOverflow(page);

    // Unsupported Share routes keep Update directly above Search, with no hole.
    await page.goto("/notifications", { waitUntil: "domcontentloaded" });
    await expect(
      sidebar.getByRole("button", { name: "Share this page", exact: true })
    ).toHaveCount(0);
    await expect(update).toBeVisible();
    const searchBox = await search.boundingBox();
    const updateBox = await update.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(updateBox).not.toBeNull();
    expect(searchBox!.y).toBeCloseTo(updateBox!.y + updateBox!.height, 0);
    const home = sidebar.getByRole("link", { name: /^6529Seize/ });
    // Overlay center, logo edge, and keyboard activation all retain link semantics.
    await home.click();
    await expect(page).toHaveURL(new URL("/", page.url()).toString());
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    await home.click({ position: { x: 1, y: 1 } });
    await expect(page).toHaveURL(new URL("/", page.url()).toString());
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    await home.focus();
    await expect(home).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(sidebarToggle).toBeFocused();
    await home.focus();
    await expect(home).not.toHaveCSS("box-shadow", "none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new URL("/", page.url()).toString());
  } finally {
    releaseVersion();
  }
});

for (const { width, stored, expectedWidth } of [
  { width: 1440, stored: "false", expectedWidth: 275 },
  { width: 1440, stored: "true", expectedWidth: 80 },
  { width: 1100, stored: "false", expectedWidth: 80 },
]) {
  test(`restores sidebar ${stored} at ${width}px before hydration @smoke @medium @large`, async ({
    page,
  }, testInfo) => {
    // This contract covers desktop-web session restoration; native/mobile
    // layouts deliberately ignore the saved desktop sidebar width.
    test.skip(
      !isDesktopWebProject(testInfo.project.name),
      "Saved desktop sidebar width does not apply to native or mobile layouts"
    );
    await page.setViewportSize({ width, height: 900 });
    await seedSidebarCollapsedState(page, stored === "true");
    const hydration = await gateSidebarHydration(page);
    const sidebar = page.getByLabel("Primary sidebar", { exact: true });
    const layout = page.getByRole("main").first().locator("..");
    try {
      const documentResponse = await page.goto("/", { waitUntil: "commit" });
      await expect(layout).toHaveAttribute("data-sidebar-ready", "false");
      await expect(sidebar).toHaveCSS("width", `${expectedWidth}px`);
      await expect(page.getByRole("main").first()).toHaveCSS(
        "padding-left",
        `${expectedWidth}px`
      );
      await expect(page.getByRole("main").first()).toBeVisible();
      if (width >= 1280 && stored === "false") {
        await expect(
          page
            .getByLabel("Primary sidebar", { exact: true })
            .locator("[data-sidebar-content]")
        ).toHaveCSS("visibility", "hidden");
      }
      expect(documentResponse).not.toBeNull();
      expect(await documentResponse?.finished()).toBeNull();
      await hydration.waitForDownloads();
      hydration.release();
      await hydration.waitForReady();
    } finally {
      hydration.release();
      await hydration.attachEvidence(testInfo);
    }
    await expect(layout).toHaveAttribute("data-sidebar-ready", "true");
    await expect(sidebar).toHaveCSS("width", `${expectedWidth}px`);
    await expect(page.getByRole("main").first()).toHaveCSS(
      "padding-left",
      `${expectedWidth}px`
    );
    await expect(
      sidebar.getByRole("button", { name: "Primary navigation", exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
}

test.describe("Sidebar language preference", () => {
  test.use({ locale: "en-US" });

  test("persists a language across reloads and restores browser language @smoke @medium", async ({
    page,
  }, testInfo) => {
    const mobile = isMobileWebProject(testInfo.project.name);
    test.skip(
      !mobile && !isDesktopWebProject(testInfo.project.name),
      "Small-screen and desktop web navigation"
    );
    await page.setViewportSize(
      mobile ? { width: 320, height: 640 } : { width: 1440, height: 900 }
    );
    await page.goto("/about", { waitUntil: "domcontentloaded" });

    const english = page.getByRole("group", { name: "Primary sidebar" });
    const french = page.getByRole("group", {
      name: "Barre latérale principale",
    });
    const englishTrigger = english.getByRole("button", {
      name: /^Language\b/,
    });
    const frenchTrigger = french.getByRole("button", { name: /^Langue\b/ });
    const choices = page.getByRole("listbox");
    const automatic = choices.getByRole("option", {
      name: "Automatic (browser language)",
      selected: true,
    });
    const frenchHeading = page.getByRole("heading", {
      level: 1,
      name: "À propos de 6529",
    });
    if (mobile) {
      await page
        .getByRole("button", { name: "Open menu", exact: true })
        .click();
    }
    await expect(englishTrigger).toBeEnabled();
    await expect(englishTrigger).toBeInViewport({ ratio: 1 });
    await expect(
      english.getByRole("button", { name: "Connect Wallet", exact: true })
    ).toBeInViewport({ ratio: 1 });
    await expect(englishTrigger).toHaveAccessibleName(
      "Language English (US) Beta"
    );
    const beta = englishTrigger.getByText("Beta", { exact: true });
    await expect(beta).toBeVisible();
    const flag = english
      .getByRole("button", { name: /^Language\b/ })
      .locator("svg")
      .first();
    await expect(flag).toHaveCSS("width", "18px");
    await expect(flag).toHaveCSS("height", "12px");
    const profile = english.getByRole("button", {
      name: "Connect Wallet",
      exact: true,
    });
    const profileArea = await profile.boundingBox();
    const hitArea = await englishTrigger.boundingBox();
    expect(
      hitArea && profileArea && hitArea.y + hitArea.height <= profileArea.y + 1
    ).toBe(true);
    expect(hitArea?.height).toBeGreaterThanOrEqual(44);
    expect(hitArea?.width).toBeGreaterThanOrEqual(44);
    await englishTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(automatic).toBeVisible();
    await expect(choices.getByRole("option")).toHaveCount(77);
    const rtlLanguages = [
      ["العربية", "ar", "اللغة العربية تجريبي", "عن 6529"],
      ["עברית", "he-IL", "שפה עברית בטא", "אודות 6529"],
      ["اردو", "ur-PK", "زبان اردو آزمائشی", "6529 کے بارے میں"],
    ] as const;
    for (const [name, locale] of rtlLanguages) {
      const option = choices.getByRole("option", { name, exact: true });
      await expect(option).toHaveAttribute("lang", locale);
      await expect(
        choices.getByRole("option", { name, exact: true }).locator("bdi")
      ).toHaveAttribute("dir", "rtl");
    }
    await expect(
      choices.getByRole("option", { name: "हिन्दी", exact: true })
    ).toHaveAttribute("lang", "hi-IN");
    const options = choices.getByRole("option");
    await expect(options.first()).toHaveAccessibleName(
      "Automatic (browser language)"
    );
    // An older cached sprite can leave new flags blank despite correct hrefs.
    await expect
      .poll(() =>
        options.evaluateAll((rows) =>
          rows.slice(1).flatMap((row) => {
            const box = row.querySelector("use")?.getBBox();
            return box && box.width > 0 && box.height > 0
              ? []
              : [row.getAttribute("lang")];
          })
        )
      )
      .toEqual([]);
    await expect(options.nth(1)).toHaveAccessibleName("Afrikaans");
    await expect(options.nth(3)).toHaveAccessibleName("Bahasa Indonesia");
    await expect(options.nth(9)).toHaveAccessibleName("Cymraeg");
    await expect(options.nth(13)).toHaveAccessibleName("English (UK)");
    await expect(options.nth(14)).toHaveAccessibleName("English (US)");
    await expect(options.nth(16)).toHaveAccessibleName("Euskara");
    await expect(options.nth(26)).toHaveAccessibleName("Lietuvių");
    const greek = choices.getByRole("option", {
      name: "Ελληνικά",
      exact: true,
    });
    const divider = await greek.evaluate((row) => {
      const rule = row.querySelector("[data-language-divider]");
      if (!rule) throw new Error("Expected a divider before Greek");
      const bounds = rule.getBoundingClientRect();
      const previous = row.previousElementSibling;
      if (!previous) throw new Error("Expected a language before Greek");
      return {
        height: bounds.height,
        width: bounds.width,
        color: getComputedStyle(rule).backgroundColor,
        hidden: rule.getAttribute("aria-hidden"),
        gap:
          row.getBoundingClientRect().top -
          previous.getBoundingClientRect().bottom,
      };
    });
    expect(divider.hidden).toBe("true");
    expect(divider.height).toBe(1);
    expect(divider.width).toBeGreaterThan(0);
    expect(divider.color).not.toBe("rgba(0, 0, 0, 0)");
    expect(divider.gap).toBeGreaterThan(1);
    await page.keyboard.press("End");
    await expect(options.last()).toHaveAccessibleName("繁體中文");
    await expect(options.last()).toBeInViewport({ ratio: 1 });
    const uzbek = choices.getByRole("option", {
      name: "Oʻzbekcha",
      exact: true,
    });
    await expect
      .poll(async () => {
        const [button, menu] = await Promise.all([
          englishTrigger.boundingBox(),
          choices.boundingBox(),
        ]);
        return !!button && !!menu && menu.y + menu.height <= button.y;
      })
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(choices).toBeHidden();
    await expect(englishTrigger).toBeFocused();
    await expect(englishTrigger).toHaveAccessibleDescription(
      "Automatic (browser language)"
    );

    await englishTrigger.click();
    // Use the loaded button. The first opening replaces the lazy trigger.
    await expect(automatic).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(choices).toBeHidden();
    await expect(englishTrigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(automatic).toBeVisible();
    for (const [name, locale, title, label] of [
      ["Euskara", "eu-ES", "6529ri buruz", "Hizkuntza Euskara Beta"],
      ["Lietuvių", "lt-LT", "Apie 6529", "Kalba Lietuvių Beta"],
    ] as const) {
      const choice = choices.getByRole("option", { name, exact: true });
      await expect(choice).toHaveAttribute("lang", locale);
      await expect(
        choices.getByRole("option", { name, exact: true }).locator("svg use")
      ).toHaveAttribute("href", `${LANGUAGE_FLAGS_URL}#${locale}`);
      await choice.click();
      const trigger = page.getByRole("button", { name: label, exact: true });
      await expect(trigger).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(
        page.getByRole("heading", { level: 1, name: title })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await trigger.click();
      await expect(choice).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(choices).toBeFocused();
      await expect(choice).toBeInViewport();
      const optionId = await choice.getAttribute("id");
      if (!optionId) throw new Error("Missing language option ID");
      await expect(choices).toHaveAttribute("aria-activedescendant", optionId);
    }
    // Uzbek moved into the Latin alphabet. Reach it by keyboard typeahead.
    await page.keyboard.press("o");
    await expect(uzbek).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    const uzbekTrigger = page.getByRole("button", {
      name: "Til Oʻzbekcha Beta",
      exact: true,
    });
    await expect(uzbekTrigger).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      page.getByRole("heading", { level: 1, name: "6529 haqida" })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await uzbekTrigger.click();
    await expect(choices).toHaveAttribute("dir", "ltr");
    await expect(choices).toHaveAttribute("lang", "uz-Latn-UZ");
    await expect(uzbek).toHaveAttribute("aria-selected", "true");
    await expect(options.nth(31)).toHaveAccessibleName("Oʻzbekcha");

    const persian = choices.getByRole("option", { name: "فارسی", exact: true });
    await expect(persian).toHaveAttribute("lang", "fa-IR");
    await expect(
      choices.getByRole("option", { name: "فارسی", exact: true }).locator("bdi")
    ).toHaveAttribute("dir", "rtl");
    await persian.click();
    const persianTrigger = page.getByRole("button", {
      name: "زبان فارسی آزمایشی",
      exact: true,
    });
    await expect(persianTrigger).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(persianTrigger).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "fa-IR");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const sidebar = page.getByRole("group", {
      name: "نوار کناری اصلی",
      exact: true,
    });
    await expect(sidebar).toBeInViewport();
    const railToggle = sidebar.getByRole("button", {
      name: "ناوبری اصلی",
      exact: true,
    });
    await expect(railToggle).toBeInViewport();
    await expect
      .poll(() =>
        railToggle.evaluate((button) => {
          const rail = button.closest('[role="group"]');
          if (!rail) return false;
          const bounds = rail.getBoundingClientRect();
          return (
            button.getBoundingClientRect().right <=
            bounds.left + bounds.width / 2
          );
        })
      )
      .toBe(true);
    await expect
      .poll(() =>
        sidebar.evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          return (
            bounds.right > document.documentElement.clientWidth / 2 &&
            bounds.left >= -1 &&
            bounds.right <= document.documentElement.clientWidth + 1
          );
        })
      )
      .toBe(true);
    await expect(
      page.getByRole("heading", { level: 1, name: "درباره 6529" })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await persianTrigger.click();
    await expect(choices).toHaveAttribute("dir", "rtl");
    await expect(choices).toHaveAttribute("lang", "fa-IR");
    await expect(persian).toHaveAttribute("aria-selected", "true");

    // A new dictionary must render even when the direction stays the same.
    for (const [name, locale, label, title] of rtlLanguages) {
      const option = choices.getByRole("option", { name, exact: true });
      await option.click();
      const trigger = page.getByRole("button", { name: label, exact: true });
      await expect(trigger).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
      await expect(trigger).toHaveAttribute("dir", "rtl");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(
        page.getByRole("heading", { level: 1, name: title, exact: true })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await trigger.click();
      await expect(choices).toHaveAttribute("dir", "rtl");
      await expect(choices).toHaveAttribute("lang", locale);
      await expect(option).toHaveAttribute("aria-selected", "true");
    }
    await expect(
      choices
        .getByRole("option", { name: "Français", exact: true })
        .locator("bdi")
    ).toHaveAttribute("dir", "ltr");
    await choices
      .getByRole("option", { name: "Français", exact: true })
      .click();
    await expect(frenchTrigger).toHaveAccessibleName("Langue Français Bêta");
    await expect(frenchHeading).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(frenchHeading).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    const notice = page.getByRole("button", {
      name: "Traductions en version bêta",
      exact: true,
    });
    await expect(notice).toBeInViewport({ ratio: 1 });
    await notice.press("Enter");
    const warning = page.getByRole("dialog", {
      name: "Traductions en version bêta",
    });
    await expect(warning).toBeVisible();
    await expect(
      warning.getByRole("button", { name: "Passer à l’anglais (États-Unis)" })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(warning).toBeHidden();
    await expect(notice).toBeFocused();
    if (mobile) {
      const opener = page.getByRole("button", {
        name: "Ouvrir le menu",
        exact: true,
      });
      await opener.press("Enter");
    }
    await expect(frenchTrigger).toHaveAccessibleName("Langue Français Bêta");
    await frenchTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(
      choices.getByRole("option", { name: "Français", selected: true })
    ).toBeVisible();
    await expect(
      choices.getByRole("option", {
        name: "Automatique (langue du navigateur)",
      })
    ).toBeVisible();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(englishTrigger).toBeFocused();
    await expect(
      page.getByRole("heading", { level: 1, name: "About 6529" })
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(automatic).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(englishTrigger).toBeFocused();
    await expectNoHorizontalOverflow(page);
    if (mobile) {
      await page.keyboard.press("Escape");
      await expect(english).toBeHidden();
      const opener = page.getByRole("button", {
        name: "Open menu",
        exact: true,
      });
      await expect(opener).toBeFocused();
      await expect(opener).toHaveAttribute("aria-expanded", "false");
    }
  });
});

test.describe("header share accessibility (ja-JP)", () => {
  test.use({ locale: "ja-JP" });

  test("localized share dialog keyboard flow @medium", async ({
    page,
  }, testInfo) => {
    test.skip(!isDesktopWebProject(testInfo.project.name), "Desktop web only");

    await page.goto("/about", { waitUntil: "domcontentloaded" });

    const trigger = page.getByRole("button", {
      name: jaShare["headerShare.trigger.ariaLabel"],
      exact: true,
    });
    await expect(trigger).toHaveAttribute("lang", "ja-JP", {
      timeout: RESPONSE_TIMEOUT_MS,
    });

    await trigger.focus();
    await page.keyboard.press("Enter");

    const dialog = page.getByRole("dialog", {
      name: jaShare["headerShare.shareModal.title"],
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("lang", "ja-JP");

    const closeButton = dialog.getByRole("button", {
      name: jaShare["headerShare.shareModal.closeAriaLabel"],
      exact: true,
    });
    await expect(closeButton).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    const farcaster = dialog.getByRole("link", {
      name: jaShare["headerShare.social.farcaster"],
      exact: true,
    });
    const systemShare = dialog.getByRole("button", {
      name: `${jaShare["headerShare.social.more"]} — ${jaShare["headerShare.social.systemShare"]}`,
      exact: true,
    });
    // The native share action, when available, follows Farcaster.
    await expect(farcaster.or(systemShare).last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(closeButton).toBeFocused();

    await page.keyboard.press("Tab");
    const browserItem = dialog.getByRole("button", {
      name: jaShare["headerShare.menu.browser"],
      exact: true,
    });
    await expect(browserItem).toBeFocused();

    await page.keyboard.press("Tab");
    const appItem = dialog.getByRole("button", {
      name: jaShare["headerShare.menu.app"],
      exact: true,
    });
    await expect(appItem).toBeFocused();

    await page.keyboard.press("Space");
    await expect(appItem).toHaveAttribute("aria-pressed", "true");

    await expectAxeClean(page, { include: ["dialog[open]"] });

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await expect(trigger).toBeFocused();
  });

  test("localized page sharing at 320px @medium", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileWebProject(testInfo.project.name),
      "Small-screen web header"
    );
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    const trigger = page.getByRole("button", {
      name: jaShare["headerPageShare.trigger.ariaLabel"],
      exact: true,
    });
    await expect(trigger).toHaveAttribute("lang", "ja-JP", {
      timeout: RESPONSE_TIMEOUT_MS,
    });
    await expect(trigger).toBeInViewport();
    await expectNoHorizontalOverflow(page);

    const header = page.getByRole("banner").filter({ has: trigger });
    const home = header.getByRole("link", { name: "6529Seize", exact: true });
    for (const width of [320, 390]) {
      await test.step(`Mobile header at ${width}px with 200% text`, async () => {
        await page.setViewportSize({
          width,
          height: width === 320 ? 640 : 844,
        });
        await page.evaluate(async () => {
          document.documentElement.style.fontSize = "200%";
          await document.fonts.ready;
        });
        const buttons = header.getByRole("button");
        const notice = header.getByRole("button", {
          name: "翻訳はベータ版です",
          exact: true,
        });
        await expect(notice).toHaveAttribute("aria-expanded", "false");
        await expect(buttons).toHaveCount(4);
        const controls = [home, ...(await buttons.all())];
        for (const target of controls) {
          await expect(target).toBeInViewport({ ratio: 1 });
          await target.click({ trial: true });
          expect(
            await target.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              const hit = element.ownerDocument.elementFromPoint(
                rect.left + rect.width / 2,
                rect.top + rect.height / 2
              );
              return {
                clear: element.contains(hit),
                largeEnough: rect.width >= 36 && rect.height >= 36,
              };
            })
          ).toEqual({ clear: true, largeEnough: true });
        }
        expect(
          await header.evaluate(
            (element) => element.scrollWidth <= element.clientWidth
          )
        ).toBe(true);
        await home.focus();
        await page.keyboard.press("Tab");
        await expect(trigger).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(notice).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(trigger).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(home).toBeFocused();
      });
    }
  });
});
