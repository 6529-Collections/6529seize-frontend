import type { Page } from "@playwright/test";

import { expect, test } from "../testHelpers";
import {
  assertNoConsoleErrors,
  assertNoFailedResponses,
  attachPageDiagnostics,
} from "../support/pageAssertions";
import { installLocalMuseumCountryCheck } from "../support/localMuseumCountryCheck";
import { MUSEUM_SETTINGS_FETCH_ERROR_PATTERN } from "../support/museumConsoleDiagnostics";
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

// The data-architecture reading room is now a set of essays, one per source
// file, under /museum/network/essays/<file-slug>. The index lists every one;
// two representative essays cover the essay template.
const ESSAYS_PATH = "/museum/network/essays";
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
];

interface ArchitectureEssay {
  readonly slug: string;
  readonly title: string;
}

const OVERVIEW: ArchitectureEssay = {
  slug: "data-architecture",
  title: "How the Museum knows and cares for art",
};

const STANDARDS: readonly ArchitectureEssay[] = [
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

const CASEY_AUDIT: ArchitectureEssay = {
  slug: "casey-reas-implementation",
  title: "Casey Reas: the first implementation audit",
};

const essayPath = (essay: ArchitectureEssay) => `${ESSAYS_PATH}/${essay.slug}`;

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

async function expectEssayPage(page: Page, essay: ArchitectureEssay) {
  await expectMuseumNavigation(page, { label: "Essays", exact: false });
  await expectMuseumHeading(page, essay.title);
  await expect(page).toHaveTitle(museumDocumentTitle(essay.title));
  await expectMuseumGeometryAcceptance(page);
  await expectMuseumRecordAtFoot(page);
  await expectMuseumColophon(page);
}

test.describe("Museum data architecture essays @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("lists the overview, all eleven standards and the Casey audit among the essays", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, ESSAYS_PATH);
      await expectMuseumNavigation(page, { label: "Essays", exact: true });
      await expectMuseumHeading(page, "Essays");
      const links = await museumLinksOnPage(page);
      for (const essay of [OVERVIEW, ...STANDARDS, CASEY_AUDIT]) {
        expect(links, `The essays index must link ${essay.title}`).toContain(
          essayPath(essay)
        );
        await expect(
          page.getByText(essay.title, { exact: true }).first()
        ).toBeVisible();
      }
    });
  });

  test("publishes the overview essay with its Record", async ({ page }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, essayPath(OVERVIEW));
      await expectEssayPage(page, OVERVIEW);
    });
  });

  test("publishes the Casey implementation audit with its Record", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, essayPath(CASEY_AUDIT));
      await expectEssayPage(page, CASEY_AUDIT);
    });
  });
});
