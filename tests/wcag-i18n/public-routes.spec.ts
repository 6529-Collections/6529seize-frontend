import { type Page } from "@playwright/test";
import {
  expect,
  expectAxeClean,
  expectFocusedLinksShowIndicator,
  expectKeyboardFocusVisibleWithinTabs,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
  withLocale,
} from "../testHelpers";
import { isMobileSurfaceProject } from "../support/surfaceSimulation";

const ABOUT_MINTING_ROUTE = "/about/minting";
const THE_MEMES_ROUTE = "/the-memes";
const THE_MEMES_STRESS_ROUTE = `${withLocale(
  THE_MEMES_ROUTE,
  "fr-FR"
)}&sort=age&sort_dir=asc`;
const SORTING_REGION_NAME = "Tri des memes";
const THE_MEMES_EMPTY_STATE_PATTERN = /Aucun meme/i;

test.describe("WCAG and i18n public route evidence @wcag @i18n @medium @large", () => {
  test("The Memes route has no WCAG 2.2 A/AA axe violations @wcag @medium @large", async ({
    page,
  }, testInfo) => {
    await page.goto(THE_MEMES_STRESS_ROUTE, { waitUntil: "domcontentloaded" });
    await waitForTheMemesRouteReady(page);

    await expectVisibleTheMemesTitle(page, testInfo.project.name);
    await expectAxeClean(page, { route: THE_MEMES_STRESS_ROUTE });
  });

  test("The Memes locale stress route keeps readable layout bounds @i18n @medium @large", async ({
    page,
  }) => {
    await page.goto(THE_MEMES_STRESS_ROUTE, { waitUntil: "domcontentloaded" });
    await waitForTheMemesRouteReady(page);

    await expect(page).toHaveTitle(/The Memes/);
    await expect(
      page.getByRole("region", { name: SORTING_REGION_NAME })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const cardLinks = page.locator('main a[href*="/the-memes/"]');
    if ((await cardLinks.count()) > 0) {
      await expect(cardLinks.first()).toHaveAttribute("href", /locale=fr-FR/);
    }
  });

  test("The Memes route exposes visible keyboard focus @wcag @keyboard @medium @large", async ({
    page,
  }) => {
    await page.goto(THE_MEMES_STRESS_ROUTE, { waitUntil: "domcontentloaded" });
    await waitForTheMemesRouteReady(page);

    const focused = await expectKeyboardFocusVisibleWithinTabs(page);

    expect(focused.tagName).not.toBe("");
  });

  test("Skip navigation stays offscreen until focused at 200% text size @wcag @keyboard @medium @large", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(ABOUT_MINTING_ROUTE, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const skipOptions = { name: "Skip to main content" };
    const skip = page.getByRole("link", skipOptions);
    await expect(
      page.getByRole("link", skipOptions).locator("..")
    ).toHaveAttribute("data-sidebar-ready", "true", { timeout: 15_000 });
    const bottom = () =>
      skip.evaluate((link) => link.getBoundingClientRect().bottom);
    expect(await bottom()).toBeLessThanOrEqual(0);
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "font-size",
        "200%",
        "important"
      );
    });
    expect(await bottom()).toBeLessThanOrEqual(0);
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    const target = page.getByRole("main").first();
    await expect(target).toHaveAttribute("id", "main-content");
    await expect(target).toBeFocused();
    expect(await bottom()).toBeLessThanOrEqual(0);
  });

  test("Links keep a visible keyboard focus indicator across the shell and page content @wcag @keyboard @medium @large", async ({
    page,
  }) => {
    await page.goto(ABOUT_MINTING_ROUTE, { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(
      page.getByRole("link", { name: "Mint the latest Meme Card" })
    ).toBeVisible();

    await expectFocusedLinksShowIndicator(page);
  });
});

async function waitForTheMemesRouteReady(page: Page) {
  await waitForRouteReady(page);
  await expect(
    page.getByRole("region", { name: SORTING_REGION_NAME })
  ).toBeVisible();
  await expect
    .poll(
      async () => {
        const hasCards =
          (await page.locator('main a[href*="/the-memes/"]').count()) > 0;
        if (hasCards) {
          return "cards";
        }

        const hasEmptyState = await page
          .getByText(THE_MEMES_EMPTY_STATE_PATTERN)
          .isVisible()
          .catch(() => false);
        if (hasEmptyState) {
          return "empty";
        }

        const statusVisible = await page
          .getByRole("status")
          .isVisible()
          .catch(() => false);
        return statusVisible ? "loading" : "waiting";
      },
      {
        message: "Expected The Memes route to settle with cards or empty state",
        timeout: 45000,
      }
    )
    .toMatch(/^(cards|empty)$/);
}

async function expectVisibleTheMemesTitle(page: Page, projectName: string) {
  if (isMobileSurfaceProject(projectName)) {
    await expect(
      page.getByRole("button", { name: "Collection : The Memes", exact: true })
    ).toBeVisible();
    return;
  }

  await expect(page.locator("h1", { hasText: "The Memes" })).toBeVisible();
}
