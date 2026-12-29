import type { Locator, Page } from "@playwright/test";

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

async function expectChartLabelsToFit(plot: Locator) {
  const collisions = await plot.evaluate((area) => {
    const ticks = Array.from(area.querySelectorAll("span"))
      .filter((tick) => tick.childElementCount === 0 && tick.offsetWidth)
      .map((tick) => tick.getBoundingClientRect());
    return ticks.filter((tick, index) =>
      ticks
        .slice(index + 1)
        .some(
          (other) =>
            tick.left < other.right &&
            tick.right > other.left &&
            tick.top < other.bottom &&
            tick.bottom > other.top
        )
    ).length;
  });
  expect(collisions).toBe(0);
  const splitNumbers = await plot.evaluate((container) =>
    Array.from(container.querySelectorAll("span"))
      .filter((tick) => tick.offsetWidth > 0)
      .filter((tick) => {
        if (
          tick.childElementCount ||
          !/^\d[\d,]*$/u.test(tick.textContent ?? "")
        )
          return false;
        const range = document.createRange();
        range.selectNodeContents(tick);
        return range.getClientRects().length > 1;
      })
      .map((tick) => tick.textContent)
  );
  expect(splitNumbers).toEqual([]);
}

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
      // The server renders the radio buttons before the explorer can
      // handle keys. It sets the canvas dimensions on the first client paint.
      await expect(
        page.getByRole("main").locator("canvas[width], canvas[height]").first()
      ).toBeVisible();
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });

      const initialWidth = page.viewportSize()!.width;
      for (const width of new Set([initialWidth, 320, 640, 820])) {
        await page.setViewportSize({ width, height: 844 });
        const rooms = page
          .getByRole("navigation", {
            name: "Rooms of the Chromie Squiggle exhibition",
            exact: true,
          })
          .getByRole("list");
        const links = rooms.getByRole("link");
        await expect(links).toHaveCount(10);
        expect(
          await links.evaluateAll(
            (items) =>
              items.filter(
                (item) => item.getAttribute("aria-current") === "page"
              ).length
          )
        ).toBe(1);
        const clippedRooms = await links.evaluateAll((items) =>
          items
            .filter((item) => {
              const box = item.getBoundingClientRect();
              return (
                box.left < -1 ||
                box.right > document.documentElement.clientWidth + 1 ||
                item.scrollWidth > item.clientWidth + 1
              );
            })
            .map((item) => item.textContent)
        );
        expect(clippedRooms).toEqual([]);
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
        await page.keyboard.press("ArrowRight");
        await page.keyboard.press("ArrowDown");
        await expect(bytes.nth(layout.columns + 1)).toBeChecked();
        await expect(bytes.nth(layout.columns + 1)).toBeFocused();
        await page.keyboard.press("Home");
        await expect(bytes.first()).toBeChecked();
      }
    });
  });

  test.describe("enlarged series text", () => {
    test.beforeEach(async ({ page }, testInfo) => {
      if (testInfo.project.name !== MOBILE_PROJECT) {
        await page.setViewportSize({ width: 820, height: 1000 });
      }
    });

    async function openAtDoubleText(page: Page, path: string) {
      await openMuseumAcceptanceRoute(page, path);
      await page.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
      });
    }

    for (const path of [
      seriesPath("chromie-squiggle"),
      MUSEUM_SUBJECTS.molnar.seriesPath,
    ]) {
      test(`shows the correction outline at double text size on ${path}`, async ({
        page,
      }, testInfo) => {
        await withDiagnostics(page, async () => {
          await openAtDoubleText(page, path);
          const mobile = testInfo.project.name === MOBILE_PROJECT;
          if (mobile) {
            // The mobile header can shift the whole essay as it hydrates.
            await expect(
              page.locator("[data-web-small-header] > header")
            ).toHaveAttribute("aria-busy", "false");
          }
          const summary = page.getByText("Suggest a change", { exact: true });
          await summary.evaluate(async (element) => {
            await document.fonts.ready;
            element.scrollIntoView({ block: "center", behavior: "instant" });
          });
          await expect(summary).toBeInViewport({ ratio: 1 });
          if (mobile) {
            await summary.tap();
          } else {
            await summary.click();
          }
          await expect(
            page.getByText(`Page: https://6529.io${path}`)
          ).toBeVisible();
          await expect(
            page.getByRole("button", { name: "Copy outline" })
          ).toBeVisible();
          await expect(
            page.getByRole("link", { name: "the Museum Wave", exact: true })
          ).toHaveAttribute(
            "href",
            "/waves/5f207393-5418-4a75-8738-e40edb44a94d"
          );
        });
      });
    }

    test("keeps room names and descriptions inside every card", async ({
      page,
    }) => {
      await withDiagnostics(page, async () => {
        await openAtDoubleText(page, seriesPath("chromie-squiggle"));
        const cards = page
          .getByRole("region", { name: "Rooms", exact: true })
          .getByRole("link");
        await expect(cards).toHaveCount(9);
        const clipped = await cards.evaluateAll((links) =>
          links
            .filter(
              (link) =>
                link.scrollWidth > link.clientWidth + 1 ||
                link.scrollHeight > link.clientHeight + 1
            )
            .map((link) => link.getAttribute("href"))
        );
        expect(clipped).toEqual([]);
      });
    });

    test("keeps mint values and linked traits readable", async ({ page }) => {
      await withDiagnostics(page, async () => {
        await openAtDoubleText(
          page,
          `${seriesPath("chromie-squiggle")}/squiggles/6529`
        );
        const neighbours = page
          .getByRole("navigation", {
            name: "Neighbouring Squiggles",
            exact: true,
          })
          .locator('a[rel="prev"], a[rel="next"]');
        await expect(neighbours).toHaveCount(2);
        const split = await neighbours.evaluateAll((links) =>
          links
            .filter((link) => {
              const digits = Array.from(link.childNodes).find(
                (node) =>
                  node.nodeType === Node.TEXT_NODE &&
                  node.textContent?.includes("#")
              );
              if (!digits) return true;
              const range = document.createRange();
              range.selectNodeContents(digits);
              return range.getClientRects().length !== 1;
            })
            .map((link) => link.textContent)
        );
        expect(split).toEqual([]);
        const mint = page
          .getByRole("region", { name: "Mint", exact: true })
          .getByRole("definition");
        const traits = page
          .getByRole("region", {
            name: "Traits in Art Blocks' metadata",
            exact: true,
          })
          .getByRole("link");
        await expect(mint.first()).toBeVisible();
        await expect(traits).toHaveCount(2);
        const squeezed = await mint.evaluateAll((values) =>
          values.flatMap((value) => {
            const width = value.getBoundingClientRect().width;
            const em = Number.parseFloat(getComputedStyle(value).fontSize);
            return width < 8 * em
              ? [value.previousElementSibling?.textContent]
              : [];
          })
        );
        expect(squeezed).toEqual([]);
        const clipped = await traits.evaluateAll((links) =>
          links
            .filter((link) => {
              const box = link.getBoundingClientRect();
              return (
                box.left < 0 ||
                box.right > document.documentElement.clientWidth + 1 ||
                link.scrollWidth > link.clientWidth + 1
              );
            })
            .map((link) => link.textContent)
        );
        expect(clipped).toEqual([]);
      });
    });

    test("keeps ownership labels within their work cards", async ({ page }) => {
      await withDiagnostics(page, async () => {
        await openAtDoubleText(page, seriesPath("century"));
        const labels = page
          .getByRole("main")
          .getByRole("article")
          .locator('[data-status="inCollection"]');
        await expect(labels.first()).toBeVisible();
        const clipped = await labels.evaluateAll(
          (badges) =>
            badges.filter((badge) => {
              const card = badge.closest("article")!.getBoundingClientRect();
              const label = badge.getBoundingClientRect();
              return (
                label.left < card.left - 1 ||
                label.right > card.right + 1 ||
                badge.scrollWidth > badge.clientWidth + 1
              );
            }).length
        );
        expect(clipped).toBe(0);
      });
    });

    test("keeps byte values and trait counts readable in Types", async ({
      page,
    }) => {
      await withDiagnostics(page, async () => {
        await openAtDoubleText(page, `${seriesPath("chromie-squiggle")}/types`);
        const values = page
          .getByRole("list", { name: /The thirty-two bytes of #\d+'s hash/ })
          .getByRole("listitem");
        await expect(values.first()).toBeVisible();
        const overrun = await values.evaluateAll((cells) =>
          cells
            .filter((cell) => {
              const bounds = cell.getBoundingClientRect();
              return Array.from(cell.children).some((child) => {
                const { left, right } = child.getBoundingClientRect();
                return left < bounds.left - 1 || right > bounds.right + 1;
              });
            })
            .map((cell) => cell.getAttribute("aria-label"))
        );
        expect(overrun).toEqual([]);

        // The narrow layout uses a list instead of the trait table.
        await page.setViewportSize({ width: 320, height: 640 });
        const names = page
          .getByRole("region", { name: "SquiggleDAO's names", exact: true })
          .getByRole("listitem");
        await expect(names.first()).toBeVisible();
        const overlapping = await names.evaluateAll((items) => {
          function textBounds(el: Element) {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Array.from(range.getClientRects());
          }

          return items.flatMap((item) => {
            const [name, count] = item.querySelectorAll("p:first-child > span");
            if (!name || !count) return ["missing name or count"];
            const values = textBounds(count);
            const collision = textBounds(name).some((a) =>
              values.some(
                (b) =>
                  a.left < b.right &&
                  a.right > b.left &&
                  a.top < b.bottom &&
                  a.bottom > b.top
              )
            );
            return collision ? [name.textContent] : [];
          });
        });
        expect(overlapping).toEqual([]);
      });
    });

    test("separates public mint dates near the phone axis breakpoint", async ({
      page,
    }) => {
      await withDiagnostics(page, async () => {
        await openMuseumAcceptanceRoute(
          page,
          `${seriesPath("chromie-squiggle")}/numbers`
        );
        const plot = page
          .getByRole("region", {
            name: "Public mint, by day (UTC)",
            exact: true,
          })
          .getByRole("img");
        await expect(plot).toBeVisible();
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        for (const width of [348, 375, 460]) {
          await page.setViewportSize({ width, height: 844 });
          await expect(plot.getByText("1 Dec", { exact: true })).toBeVisible();
          await expectChartLabelsToFit(plot);
        }
        await expect(plot.getByText("15 Jan", { exact: true })).toBeVisible();
      });
    });

    test("separates the mint chart years and retains the monthly table", async ({
      page,
    }) => {
      await withDiagnostics(page, async () => {
        await openAtDoubleText(
          page,
          `${seriesPath("chromie-squiggle")}/numbers`
        );
        const types = page
          .getByRole("region", { name: "Types", exact: true })
          .getByRole("listitem");
        await expect(types).toHaveCount(6);
        const bars = await types.evaluateAll((rows) =>
          rows.map((row) => {
            const bar = row.querySelector("span[aria-hidden=true][style]");
            return {
              width: bar?.getBoundingClientRect().width ?? 0,
              overflow: row.scrollWidth - row.clientWidth,
            };
          })
        );
        for (const [index, bar] of bars.entries()) {
          expect(bar.overflow).toBeLessThanOrEqual(1);
          expect(bar.width).toBeGreaterThan(0);
          if (index > 0) expect(bar.width).toBeLessThan(bars[index - 1]!.width);
        }
        for (const name of [
          "Public mint, by day (UTC)",
          "Colour at the start of the line",
        ]) {
          const plot = page
            .getByRole("region", { name, exact: true })
            .getByRole("img");
          await expect(plot).toBeVisible();
          await expectChartLabelsToFit(plot);
        }
        const chart = { name: "After the pause, by month (UTC)", exact: true };
        const section = page.getByRole("region", chart);
        const years = section
          .getByRole("img")
          .locator("span:visible")
          .filter({ hasText: /^20\d{2}$/ });
        const ticks = await years.evaluateAll((spans) =>
          spans.map((span) => {
            const { left, right } = span.getBoundingClientRect();
            return { left, right };
          })
        );
        expect(ticks.length).toBeGreaterThanOrEqual(2);
        for (const [index, tick] of ticks.slice(1).entries()) {
          expect(tick.left).toBeGreaterThan(ticks[index]!.right);
        }
        await page.getByRole("region", chart).locator("summary").press("Enter");
        await expect(section.getByRole("table")).toBeVisible();
        expect(
          await section.getByRole("table").locator("tbody tr").count()
        ).toBeGreaterThan(ticks.length);
      });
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
