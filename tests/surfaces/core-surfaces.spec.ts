import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import type { Locator, Page } from "@playwright/test";
import {
  isCapacitorSimulationProject,
  isDesktopWebProject,
  isMobileWebProject,
  isMobileSurfaceProject,
} from "../support/surfaceSimulation";

const NAVIGATION_TIMEOUT_MS = 15000;
const WAVE_SCORE_RESULT = /Wave Score.*About.*Network & Reputation/i;
const WAVE_SCORE_HEADING = "Wave score transparency";
const TDH_CURRENT_BOOSTS_HEADING = "Current boosts";
const REQUIRED_DELEGATION_ACTIONS = [
  "Delegation",
  "Consolidation",
  "Delegation Manager",
];

async function gotoReady(page: Page, path: string) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await waitForRouteReady(page);
  await expectNoHorizontalOverflow(page);
}

async function forceExpandedDesktopSidebar(page: Page) {
  await page.addInitScript(() => {
    if (globalThis.self !== globalThis.top) {
      return;
    }
    globalThis.sessionStorage.setItem("sidebarCollapsed", "false");
  });
}

async function openWaveScoreFromSearch(page: Page, searchButton: Locator) {
  await searchButton.click();
  const searchInput = page.locator("#header-search-input");
  // The search modal loads on demand, so the first open waits for its chunk.
  await expect(searchInput).toBeVisible({ timeout: NAVIGATION_TIMEOUT_MS });
  await searchInput.fill("wave score");
  const result = page.getByRole("option", { name: WAVE_SCORE_RESULT }).first();
  await expect(result).toBeVisible();
  await result.click();
  await expectWaveScorePage(page);
}

async function expectWaveScorePage(page: Page) {
  await expect(page).toHaveURL(/\/network\/wave-score$/, {
    timeout: NAVIGATION_TIMEOUT_MS,
  });
  await waitForRouteReady(page);
  await expect(
    page.getByRole("heading", { level: 1, name: WAVE_SCORE_HEADING })
  ).toBeVisible();
}

async function expectTdhExplainer(page: Page) {
  await waitForRouteReady(page, { readySelector: "main h1" });
  // Shared staging has the Explained redesign before its rollout to main.
  const explained =
    (await page
      .getByRole("main")
      .locator('[data-explained-shell="tdh"]')
      .count()) > 0;
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: explained ? "Total Days Held" : "How TDH is calculated",
      exact: true,
    })
  ).toBeVisible();
  return explained;
}

async function expectLinkHref(page: Page, name: string, href: string) {
  await expect(page.getByRole("link", { name })).toHaveAttribute("href", href);
}

test.describe("Core app surface coverage @surface @medium @large", () => {
  test("desktop header search opens the Wave Score page", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isDesktopWebProject(testInfo.project.name),
      "desktop header search is covered on the desktop web shell"
    );

    await forceExpandedDesktopSidebar(page);
    await gotoReady(page, "/");
    await openWaveScoreFromSearch(
      page,
      page
        .locator('[aria-label="Primary sidebar"]')
        .getByRole("button", { name: "Search" })
    );
  });

  test("desktop sidebar navigates About Network Data to TDH", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isDesktopWebProject(testInfo.project.name),
      "desktop sidebar expansion is covered on the desktop web shell"
    );

    await forceExpandedDesktopSidebar(page);
    await gotoReady(page, "/");

    const nav = page.getByRole("navigation", { name: "Desktop navigation" });
    const network = nav.getByRole("button", { name: "Network & Reputation" });
    const tdh = nav.getByRole("link", { name: "TDH", exact: true });
    const nfts = nav.getByRole("button", { name: "NFTs", exact: true });
    await expect(nfts).toBeEnabled();
    await nfts.focus();
    await page.keyboard.press("Tab");
    await expect(
      nav.getByRole("link", { name: "Museum", exact: true })
    ).toBeFocused();
    await nav.getByRole("button", { name: "About", exact: true }).click();
    await expect(network).toBeVisible();
    await network.focus();
    await page.keyboard.press("Tab");
    await expect(
      nav.getByRole("button", { name: "Safe Collecting", exact: true })
    ).toBeFocused();
    await network.click();
    await tdh.click();

    await expect(page).toHaveURL(/\/network\/tdh$/, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await waitForRouteReady(page);
    await expectTdhExplainer(page);
  });

  test("mobile menu navigates NFTs to The Memes", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileWebProject(testInfo.project.name),
      "mobile slide-out navigation is covered on the mobile web shell"
    );

    await gotoReady(page, "/");

    const open = page.getByRole("button", { name: "Open menu", exact: true });
    await expect(open).toBeEnabled();
    await open.press("Enter");
    const sidebar = page.getByRole("group", { name: "Primary sidebar" });
    const home = sidebar.getByRole("link", { name: /^6529Seize/ });
    const connect = sidebar.getByRole("button", {
      name: "Connect Wallet",
      exact: true,
    });
    await expect(home).toBeFocused();
    await expect(connect).toBeEnabled();
    await page.keyboard.press("Shift+Tab");
    await expect(connect).toBeFocused();
    await expect(connect).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Tab");
    await expect(home).toBeFocused();
    await expect(home).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await open.click();
    const nav = page.getByRole("navigation", { name: "Desktop navigation" });
    await nav.getByRole("button", { name: "NFTs" }).focus();
    await page.keyboard.press("Tab");
    await expect(
      nav.getByRole("link", { name: "Museum", exact: true })
    ).toBeFocused();
    const join = nav.getByRole("link", { name: "Join 6529", exact: true });
    await expect(join).toBeVisible();
    const enlarged = await page.addStyleTag({
      content:
        "[data-primary-sidebar] nav span { font-size: 200% !important; line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }",
    });
    try {
      const label = join.getByText("Join 6529", { exact: true });
      await expect(label).toHaveCSS("white-space", "normal");
      await expect
        .poll(() =>
          label.evaluate((element) => element.scrollWidth - element.clientWidth)
        )
        .toBeLessThanOrEqual(1);
    } finally {
      await enlarged.evaluate((node) => {
        node.parentNode?.removeChild(node);
      });
    }
    await nav.getByRole("button", { name: "NFTs" }).click();
    await nav
      .getByLabel("NFTs items")
      .getByRole("link", { name: "The Memes", exact: true })
      .click();

    await expect(page).toHaveURL((url) => url.pathname === "/the-memes");
    await waitForRouteReady(page);
    await expect(
      page.getByRole("button", { name: "Collection: The Memes" })
    ).toBeVisible();
  });

  test("mobile header search opens the Wave Score page", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isMobileSurfaceProject(testInfo.project.name),
      "mobile header search is covered on mobile and Capacitor simulation projects"
    );

    await gotoReady(page, "/");
    await openWaveScoreFromSearch(
      page,
      page.getByRole("button", { name: "Search" })
    );
  });

  test("iPhone Safari suppresses focus zoom without disabling web scaling", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "This checks Safari policy in browser simulation; real iPhone gestures are tested separately"
    );
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", {
        configurable: true,
        value:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      });
    });
    await gotoReady(page, "/");
    const viewport = page.locator('meta[name="viewport"]');
    await expect(viewport).toHaveAttribute("content", /maximum-scale=1(?:,|$)/);
    await expect(viewport).toHaveAttribute("content", /user-scalable=yes/);
    await page
      .getByRole("link", { name: "Open network health dashboard" })
      .click();
    await expect(page).toHaveURL(/\/network\/health$/, {
      timeout: NAVIGATION_TIMEOUT_MS,
    });
    await expect(viewport).toHaveAttribute("content", /maximum-scale=1(?:,|$)/);
    await expect(viewport).toHaveAttribute("content", /user-scalable=yes/);
  });

  test("Capacitor simulations apply native viewport setup", async ({
    page,
  }, testInfo) => {
    test.skip(
      !isCapacitorSimulationProject(testInfo.project.name),
      "Capacitor setup is covered only on Capacitor simulation projects"
    );

    await gotoReady(page, "/");

    await expect(page.locator("body")).toHaveClass(/capacitor-native/);
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      "content",
      /viewport-fit=cover/
    );
  });

  test("Wave Score calculator validates short input", async ({ page }) => {
    await gotoReady(page, "/network/wave-score?returnTo=/waves/test-wave");

    await expect(
      page.getByRole("link", { name: "Back to wave" })
    ).toHaveAttribute("href", "/waves/test-wave");
    await page.locator("#wave-score-calculator-input").fill("x");
    await page.getByRole("button", { name: "Score", exact: true }).click();

    await expect(page.locator("#wave-score-calculator-error")).toContainText(
      "Enter a wave name, wave id, or wave URL."
    );
  });

  test("TDH explainer links to network reference pages", async ({ page }) => {
    await gotoReady(page, "/network/tdh");

    const explained = await expectTdhExplainer(page);
    if (explained) {
      const chapter = page.getByRole("region", {
        name: /^\d+ pages to go deeper, then the shelf\.$/,
      });
      await expect(chapter).toBeVisible();
      for (const [name, href] of [
        [
          "1 How it works Time, rarity, collections and you: models to move.",
          "/network/tdh/how-it-works",
        ],
        ["S1 Specification Every rule, exactly.", "/network/tdh/specification"],
        [
          "S4 Versions and boosts Every boost schedule so far.",
          "/network/tdh/historic-boosts",
        ],
        ["S5 Glossary Each word, one meaning.", "/network/tdh/glossary"],
      ] as const) {
        const link = chapter.getByRole("link", { name, exact: true });
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute("href", href);
      }
      await chapter
        .getByRole("link", {
          name: "1 How it works Time, rarity, collections and you: models to move.",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(/\/network\/tdh\/how-it-works$/);
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "How TDH is calculated",
          exact: true,
        })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      return;
    }
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: TDH_CURRENT_BOOSTS_HEADING,
        exact: true,
      })
    ).toBeVisible();
    await expectLinkHref(page, "Definitions", "/network/definitions");
    await expectLinkHref(
      page,
      "Network TDH Stats",
      "/network/health/network-tdh"
    );
    await expectLinkHref(page, "Levels", "/network/levels");
  });

  test("Safe Collecting renders disconnected-safe choices", async ({
    page,
  }) => {
    await gotoReady(page, "/safe-collecting");

    await expect(
      page.getByRole("heading", { level: 1, name: "Safe Collecting" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "All tools", exact: true })
    ).toBeVisible();
    for (const name of REQUIRED_DELEGATION_ACTIONS) {
      await expect(
        page.getByRole("button", { name, exact: true })
      ).toBeVisible();
    }
    await expect(
      page.getByRole("heading", { name: "Manage by Collection" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /The Memes/ })).toBeVisible();
  });

  test("FAQ child article renders article navigation", async ({ page }) => {
    await gotoReady(page, "/safe-collecting/faq/register-delegation");

    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" })
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "How to Register a Delegation?" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "All FAQ topics" })
    ).toHaveAttribute("href", "/safe-collecting/faq");
    await expect(
      page.getByRole("navigation", {
        name: "FAQ article navigation",
      })
    ).toBeVisible();
  });
});
