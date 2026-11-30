import type { Page } from "@playwright/test";

import { expect, test } from "../testHelpers";
import {
  assertNoConsoleErrors,
  assertNoFailedResponses,
  attachPageDiagnostics,
} from "../support/pageAssertions";
import { installLocalMuseumCountryCheck } from "../support/localMuseumCountryCheck";
import {
  expectMuseumHeading,
  expectMuseumNavigation,
  expectMuseumRecordAtFoot,
  MUSEUM_COLD_LOAD_TIMEOUT_MS,
  MUSEUM_SUBJECTS,
  museumRecordBlock,
  museumDocumentTitle,
  openMuseumAcceptanceRoute,
} from "../support/museumReleaseAcceptance";
import { MUSEUM_SENSOR_POLICY_ERROR_PATTERN } from "../support/museumConsoleDiagnostics";

// The rights guides are essays now, and a work's rights are part of its
// Record. The GitHub-backed rights addresses are gone and return 404.
const MOBILE_PROJECT = "web-mobile-chromium";
const MOBILE_VIEWPORT = { width: 390, height: 844 } as const;
const RIGHTS_ESSAY = {
  path: "/museum/network/essays/rights-and-licenses",
  title: "Rights in digital art",
} as const;
const LOCAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS = [
  /^Analytics SDK: TypeError: Failed to fetch(?:\n|$)/,
  /^Error checking Cross-Origin-Opener-Policy: Failed to fetch(?: \(6529\.io\))?(?:\n|$)/,
  MUSEUM_SENSOR_POLICY_ERROR_PATTERN,
];

async function withDiagnostics(page: Page, run: () => Promise<void>) {
  const diagnostics = attachPageDiagnostics(page);
  try {
    await run();
  } finally {
    assertNoConsoleErrors(diagnostics, {
      allowedConsoleErrorPatterns: LOCAL_SHELL_ALLOWED_CONSOLE_ERROR_PATTERNS,
    });
    assertNoFailedResponses(diagnostics);
  }
}

test.describe("Museum rights @surface @readonly", () => {
  test.setTimeout(180_000);

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    await installLocalMuseumCountryCheck(page, baseURL);
    page.setDefaultNavigationTimeout(MUSEUM_COLD_LOAD_TIMEOUT_MS);
    if (testInfo.project.name === MOBILE_PROJECT) {
      await page.setViewportSize(MOBILE_VIEWPORT);
      expect(page.viewportSize()).toEqual(MOBILE_VIEWPORT);
    }
  });

  test("publishes the rights guide as an essay with its Record", async ({
    page,
  }) => {
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, RIGHTS_ESSAY.path);
      await expectMuseumNavigation(page, { label: "Essays", exact: false });
      await expectMuseumHeading(page, RIGHTS_ESSAY.title);
      await expect(page).toHaveTitle(museumDocumentTitle(RIGHTS_ESSAY.title));
      await expectMuseumRecordAtFoot(page);
    });
  });

  test("shows an accessioned work's licence on the work page and its rights in the Record", async ({
    page,
  }) => {
    const work = MUSEUM_SUBJECTS.century;
    await withDiagnostics(page, async () => {
      await openMuseumAcceptanceRoute(page, work.path);
      await expectMuseumHeading(page, work.title);
      await expect(
        page.getByText(/CC BY-NC 4\.0/u).first(),
        "The work's credit names its licence"
      ).toBeVisible();
      await expectMuseumRecordAtFoot(page);
      // The Record states the work's rights as a fact of its own.
      const record = museumRecordBlock(page);
      await expect(
        record.getByText("Rights", { exact: true }).first()
      ).toBeVisible();
    });
  });
});
