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
  expectMuseumGeometryAcceptance,
  expectMuseumHeading,
  expectMuseumNavigation,
  expectMuseumRecordAtFoot,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  museumDocumentTitle,
  museumLinksOnPage,
  openMuseumAcceptanceRoute,
} from "../support/museumReleaseAcceptance";

// The data-architecture reading room is a set of About texts, one per source
// file, under /museum/network/about/<file-slug>. About links its Standards
// page, which lists every one; two representative texts cover the About text
// template.
const ABOUT_PATH = "/museum/network/about";
const STANDARDS_PATH = `${ABOUT_PATH}/standards`;
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const DEPLOYED_ENVIRONMENT =
  process.env["PLAYWRIGHT_ENV"] === "staging" ||
  process.env["PLAYWRIGHT_ENV"] === "production";
const SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS = [
  // These exact shell transport diagnostics are unrelated to Museum content;
  // HTTP 5xx responses and every other console error still fail.
  /^Error checking Cross-Origin-Opener-Policy: Failed to fetch(?: \(6529\.io\))?(?:\n|$)/,
  MUSEUM_SETTINGS_FETCH_ERROR_PATTERN,
  /^Failed to fetch cookie consent status Error: Network request failed\. Please check your connection and try again\. \(https:\/\/api(?:\.staging)?\.6529\.io\/api\/policies\/country-check\)(?:\n|$)/,
  ...(DEPLOYED_ENVIRONMENT
    ? []
    : [
        /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/,
        /^Failed to fetch seize settings Error: HTTP error! status: 429(?:\n|$)/,
        /^Failed to fetch cookie consent status Rate limit exceeded(?:\n|$)/,
        /^Failed to load resource: the server responded with a status of 429 \(\)$/,
      ]),
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
];

interface ArchitectureText {
  readonly slug: string;
  readonly title: string;
}

const OVERVIEW: ArchitectureText = {
  slug: "data-architecture",
  title: "How the Museum knows and cares for art",
};

const STANDARDS: readonly ArchitectureText[] = [
  { slug: "spectrum", title: "Spectrum 5.1: the work of running a collection" },
  { slug: "cidoc-crm", title: "CIDOC CRM: a history made of events" },
  { slug: "lido", title: "LIDO: a public catalogue record that can travel" },
  { slug: "premis", title: "PREMIS: keeping a digital artwork usable" },
  { slug: "prov-o", title: "PROV-O: following the evidence" },
  {
    slug: "getty-aat-ulan",
    title: "Getty AAT and ULAN: shared names for art and artists",
  },
  {
    slug: "iiif",
    title: "IIIF: a shared plan for presenting digital objects",
  },
  { slug: "c2pa", title: "C2PA: signed claims about media" },
  { slug: "bagit", title: "BagIt: a package that can be checked on arrival" },
  { slug: "ocfl", title: "OCFL: preserving every version" },
  { slug: "caip-19", title: "CAIP-19: an address for a chain asset" },
];

const CASEY_AUDIT: ArchitectureText = {
  slug: "casey-reas-implementation",
  title: "The Casey Reas gift in the Museum's records",
};

const textPath = (text: ArchitectureText) => `${ABOUT_PATH}/${text.slug}`;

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

async function expectAboutTextPage(page: Page, text: ArchitectureText) {
  await expectMuseumNavigation(page, { label: "About", exact: false });
  await expectMuseumHeading(page, text.title);
  await expect(page).toHaveTitle(museumDocumentTitle(text.title));
  await expectMuseumGeometryAcceptance(page);
  await expectMuseumRecordAtFoot(page);
  await expectMuseumColophon(page);
}

test.describe("Museum data architecture texts @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("lists the overview, all eleven standards and the Casey audit on the Standards page that About links", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, ABOUT_PATH);
      await expectMuseumNavigation(page, { label: "About", exact: true });
      expect(
        await museumLinksOnPage(page),
        "About must link its Standards page"
      ).toContain(STANDARDS_PATH);
      await openMuseumAcceptanceRoute(page, STANDARDS_PATH);
      await expectMuseumNavigation(page, { label: "About", exact: false });
      await expectMuseumHeading(page, "Standards");
      const links = await museumLinksOnPage(page);
      for (const text of [OVERVIEW, ...STANDARDS, CASEY_AUDIT]) {
        expect(links, `Standards must link ${text.title}`).toContain(
          textPath(text)
        );
        await expect(
          page.getByText(text.title, { exact: true }).first()
        ).toBeVisible();
      }
    });
  });

  test("publishes the overview text with its Record", async ({ page }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, textPath(OVERVIEW));
      await expectAboutTextPage(page, OVERVIEW);
    });
  });

  test("publishes the Casey implementation audit with its Record", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, textPath(CASEY_AUDIT));
      await expectAboutTextPage(page, CASEY_AUDIT);
    });
  });
});
