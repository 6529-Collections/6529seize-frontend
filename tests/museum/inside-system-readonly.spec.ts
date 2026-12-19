import type { Page } from "@playwright/test";

import { expect, test } from "../testHelpers";
import {
  assertNoConsoleErrors,
  assertNoFailedResponses,
  attachPageDiagnostics,
} from "../support/pageAssertions";
import { installLocalMuseumCountryCheck } from "../support/localMuseumCountryCheck";
import {
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
  MUSEUM_SETTINGS_FETCH_ERROR_PATTERN,
} from "../support/museumConsoleDiagnostics";
import {
  expectMuseumColophon,
  expectMuseumHeading,
  expectMuseumNavigation,
  expectMuseumRecordAtFoot,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  MUSEUM_SUBJECTS,
  museumDocumentTitle,
  museumLinksOnPage,
  openMuseumAcceptanceRoute,
} from "../support/museumReleaseAcceptance";

// The GitHub-backed "Inside the System" explorers are retired with the
// GitHub publication; their old addresses return the Museum's 404 page. Each
// project is now a series page, which lists the series' works.
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS = [
  /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/,
  /^Error checking Cross-Origin-Opener-Policy: Failed to fetch(?: \(6529\.io\))?(?:\n|$)/,
  MUSEUM_SETTINGS_FETCH_ERROR_PATTERN,
  /^Failed to fetch cookie consent status Error: Network request failed\. Please check your connection and try again\. \(https:\/\/api(?:\.staging)?\.6529\.io\/api\/policies\/country-check\)(?:\n|$)/,
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
];

const SERIES = [
  { slug: "century", title: "CENTURY" },
  { slug: "pre-process", title: "Pre-Process" },
  { slug: "phototaxis", title: "Phototaxis" },
  { slug: "923-empty-rooms", title: "923 EMPTY ROOMS" },
  { slug: "ex-nihilo-cosmos", title: "Ex Nihilo (Cosmos)" },
] as const;

const seriesPath = (slug: string) => `/museum/network/series/${slug}`;

async function withDiagnostics(page: Page, run: () => Promise<void>) {
  const diagnostics = attachPageDiagnostics(page);
  try {
    await run();
  } finally {
    assertNoConsoleErrors(diagnostics, {
      allowedConsoleErrorPatterns: SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS,
    });
    assertNoFailedResponses(diagnostics);
  }
}

test.describe("Museum series pages @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("renders each series page with its works", async ({ page }) => {
    await withDiagnostics(page, async () => {
      for (const series of SERIES) {
        await openMuseumAcceptanceRoute(page, seriesPath(series.slug));
        await expectMuseumNavigation(page, {
          label: "Collection",
          exact: false,
        });
        await expectMuseumHeading(page, series.title);
        await expect(page).toHaveTitle(museumDocumentTitle(series.title));
        const links = await museumLinksOnPage(page);
        expect(
          links.some((href) => href.startsWith("/museum/network/works/")),
          `${series.title} must list its works`
        ).toBe(true);
        expect(links, `${series.title} must name its artist`).toContain(
          "/museum/network/artists/casey-reas"
        );
        await expectMuseumRecordAtFoot(page);
        await expectMuseumColophon(page);
      }
    });
  });

  test("keeps the Squiggle bytes readable and moves one row at a time with enlarged text", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(
        page,
        `${seriesPath("chromie-squiggle")}/script`
      );
      const bytes = page
        .getByRole("radiogroup", { name: "The hash's thirty-two bytes" })
        .getByRole("radio");
      await expect(bytes).toHaveCount(32);
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });

      const layout = await bytes.evaluateAll((cells) => {
        const firstTop = cells[0]!.getBoundingClientRect().top;
        const columns = cells.filter(
          (cell) => cell.getBoundingClientRect().top === firstTop
        ).length;
        const overflowing = cells.filter((cell) => {
          const box = cell.getBoundingClientRect();
          return Array.from(cell.children).some((child) => {
            const text = child.getBoundingClientRect();
            return text.left < box.left || text.right > box.right;
          });
        });
        return { columns, overflowing: overflowing.length };
      });
      expect(layout.overflowing).toBe(0);
      await bytes.first().press("ArrowDown");
      await expect(bytes.nth(layout.columns)).toBeFocused();
      await expect(bytes.nth(layout.columns)).toBeChecked();
      await page.keyboard.press("ArrowUp");
      await expect(bytes.first()).toBeFocused();
      await expect(bytes.first()).toBeChecked();
    });
  });

  test("shows a work's object number and links its series", async ({
    page,
  }) => {
    const work = MUSEUM_SUBJECTS.century;
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, work.path);
      await expectMuseumNavigation(page, { label: "Collection", exact: false });
      await expectMuseumHeading(page, work.title);
      await expect(
        page.getByText(`Object number ${work.objectNumber}`, { exact: true })
      ).toBeVisible();
      const links = await museumLinksOnPage(page);
      expect(links, "The work must link its series").toContain(work.seriesPath);
      await expectMuseumRecordAtFoot(page);
    });
  });
});
