import type { Page } from "@playwright/test";

import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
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
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  MUSEUM_NAVIGATION_NAME,
  museumDocumentTitle,
  openMuseumAcceptanceRoute,
} from "../support/museumReleaseAcceptance";

const ABOUT_PATH = "/museum/network/about";
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const ALLOWED_CONSOLE_ERROR_PATTERNS = [
  /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/u,
  /^Error checking Cross-Origin-Opener-Policy: Failed to fetch(?: \(6529\.io\))?(?:\n|$)/u,
  MUSEUM_SETTINGS_FETCH_ERROR_PATTERN,
  /^Failed to fetch cookie consent status Error: Network request failed\./u,
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
];

function parseRgb(value: string): [number, number, number] | null {
  const match = value.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/u
  );
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function luminance(value: string): number {
  const rgb = parseRgb(value);
  if (rgb === null) {
    return -1;
  }
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

async function expectSafeLinks(page: Page) {
  const problems = await page.evaluate(() =>
    [...document.querySelectorAll("a[href]")].flatMap((anchor) => {
      const href = anchor.getAttribute("href") ?? "";
      const target = anchor.getAttribute("target") ?? "";
      const rel = new Set(
        (anchor.getAttribute("rel") ?? "").toLowerCase().split(/\s+/u)
      );
      const issues: string[] = [];
      if (/^javascript:/iu.test(href)) issues.push(`javascript URL: ${href}`);
      if (/^http:/iu.test(href)) issues.push(`insecure URL: ${href}`);
      if (/^https?:/iu.test(href)) {
        const parsed = new URL(href);
        if (parsed.username || parsed.password) {
          issues.push(`credential-bearing URL: ${parsed.origin}`);
        }
      }
      if (
        target === "_blank" &&
        (!rel.has("noopener") || !rel.has("noreferrer"))
      ) {
        issues.push(`unsafe new-tab link: ${href}`);
      }
      return issues;
    })
  );
  expect(problems, problems.join("\n")).toEqual([]);
}

test.describe("Museum About @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("keeps About readable, linked to the Museum's policies, and free of browser failures", async ({
    page,
  }) => {
    const diagnostics = attachPageDiagnostics(page);
    let primaryError: unknown = null;
    try {
      await openMuseumAcceptanceRoute(page, ABOUT_PATH);
      await expectMuseumNavigation(page, { label: "About", exact: true });
      // The page opens on its idea; its document title stays "About".
      await expectMuseumHeading(page, "The museum of the network");
      await expect(page).toHaveTitle(museumDocumentTitle("About"));
      await expectNoHorizontalOverflow(page, { tolerancePx: 1 });
      await expectSafeLinks(page);

      const hierarchy = await page.evaluate((navigationName) => {
        const navigation = [...document.querySelectorAll("nav")].find(
          (element) => element.getAttribute("aria-label") === navigationName
        );
        const root = navigation?.closest(".tailwind-scope") ?? document.body;
        const heading = root.querySelector("h1");
        const sectionHeading = root.querySelector("h2");
        const body = [...root.querySelectorAll("p")].find(
          (paragraph) =>
            paragraph.closest("footer, header, nav, dl, figcaption") === null &&
            (paragraph.textContent?.trim().length ?? 0) >= 80
        );
        if (!heading || !sectionHeading || !body) {
          throw new Error("museum_about_readability_elements_missing");
        }
        const style = (element: Element) => {
          const computed = getComputedStyle(element);
          return {
            color: computed.color,
            fontSize: Number.parseFloat(computed.fontSize),
            lineHeight: Number.parseFloat(computed.lineHeight),
          };
        };
        return {
          heading: style(heading),
          sectionHeading: style(sectionHeading),
          body: style(body),
        };
      }, MUSEUM_NAVIGATION_NAME);

      expect(hierarchy.heading.fontSize).toBeGreaterThanOrEqual(28);
      expect(hierarchy.heading.lineHeight).toBeGreaterThanOrEqual(
        hierarchy.heading.fontSize
      );
      expect(hierarchy.sectionHeading.fontSize).toBeGreaterThanOrEqual(20);
      expect(hierarchy.body.fontSize).toBeGreaterThanOrEqual(16);
      expect(hierarchy.body.lineHeight).toBeGreaterThanOrEqual(
        hierarchy.body.fontSize * 1.35
      );
      expect(luminance(hierarchy.heading.color)).toBeGreaterThan(
        luminance(hierarchy.body.color)
      );

      // Policies are listed under Decisions and, on About, as the Policies
      // line of How the Museum works. A policy has a page only once a
      // recorded decision adopts it, so the line appears only when the
      // registry holds an adopted policy; when it does, every link in it
      // opens a policy page.
      const policiesLine = page
        .getByRole("region", { name: "How the Museum works", exact: true })
        .getByRole("listitem")
        .filter({ hasText: /^Policies\./u });
      if ((await policiesLine.count()) > 0) {
        await expect(policiesLine).toBeVisible();
        const policyLinks = policiesLine.getByRole("link");
        await expect(policyLinks.first()).toBeVisible();
        const policyHrefs = await policyLinks.evaluateAll((anchors) =>
          anchors.map(
            (anchor) => new URL((anchor as HTMLAnchorElement).href).pathname
          )
        );
        expect(
          policyHrefs.every((href) =>
            href.startsWith("/museum/network/policies/")
          ),
          "About's Policies list must link the Museum's policy pages"
        ).toBe(true);
      }
      // The GitHub-backed source panel is retired with the GitHub publication.
      await expect(
        page.getByRole("link", { name: "Propose an edit", exact: true })
      ).toHaveCount(0);
      await expectMuseumColophon(page);
    } catch (error) {
      primaryError = error;
    }
    const diagnosticErrors: unknown[] = [];
    try {
      assertNoConsoleErrors(diagnostics, {
        allowedConsoleErrorPatterns: ALLOWED_CONSOLE_ERROR_PATTERNS,
      });
    } catch (error) {
      diagnosticErrors.push(error);
    }
    try {
      assertNoFailedResponses(diagnostics);
    } catch (error) {
      diagnosticErrors.push(error);
    }
    if (primaryError !== null && diagnosticErrors.length > 0) {
      throw new AggregateError(
        [primaryError, ...diagnosticErrors],
        "Museum About assertion and browser diagnostics failed"
      );
    }
    if (primaryError !== null) {
      throw primaryError;
    }
    if (diagnosticErrors.length > 0) {
      throw new AggregateError(
        diagnosticErrors,
        "Museum About browser diagnostics failed"
      );
    }
  });
});
