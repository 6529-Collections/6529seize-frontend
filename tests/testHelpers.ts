import { test as base } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";

import {
  assertNoPageErrors,
  attachPageDiagnostics,
  attachPageDiagnosticsArtifact,
} from "./support/pageAssertions";
import { installReadonlyMutationGuard } from "./support/readonlyMutationGuard";
import { installSurfaceSimulation } from "./support/surfaceSimulation";
import { attachMuseumMediaDiagnostics } from "./support/museumMediaDiagnostics";
import {
  compileDevRoutes,
  DEV_ROUTE_WARMUP_TIMEOUT_MS,
} from "./support/devRouteWarmup";

const STAGING_HOSTNAME = "staging.6529.io";
const STAGING_ACCESS_COOKIE_NAME = "x-6529-auth";
const STAGING_ACCESS_CODE =
  process.env["PLAYWRIGHT_STAGING_ACCESS_CODE"] ?? process.env["STAGING_AUTH"];
type PageGoto = (...args: Parameters<Page["goto"]>) => ReturnType<Page["goto"]>;

function getAccessCodeInput(page: Page) {
  return page
    .getByLabel(/^(Team Login|Team access code)$/)
    .or(page.getByPlaceholder("Team Login", { exact: true }))
    .first();
}

/** Unlocks the staging access gate on navigation; for extra pages too. */
export async function installStagingAccessUnlock(page: Page) {
  const originalGoto = page.goto.bind(page) as PageGoto;
  const gotoWithAccessUnlock: PageGoto = async (...args) => {
    const response = await originalGoto(...args);
    if (!(await isAccessGateVisible(page))) {
      return response;
    }

    if (!isStagingPage(page)) {
      return response;
    }

    await submitStagingAccess(page, originalGoto);
    return originalGoto(...args);
  };

  page.goto = gotoWithAccessUnlock as Page["goto"];
}

/** Seeds the staging access cookie; for contexts a spec creates itself. */
export async function seedStagingAccessCookie(
  context: BrowserContext,
  baseURL?: string
) {
  if (!shouldUnlockStaging(baseURL) || !STAGING_ACCESS_CODE) {
    return;
  }

  await context.addCookies([
    {
      domain: STAGING_HOSTNAME,
      name: STAGING_ACCESS_COOKIE_NAME,
      path: "/",
      sameSite: "Strict",
      secure: true,
      value: STAGING_ACCESS_CODE,
    },
  ]);
}

async function submitStagingAccess(page: Page, goto: PageGoto) {
  if (!(await isAccessGateVisible(page))) {
    return;
  }

  if (!isStagingPage(page)) {
    return;
  }

  if (!STAGING_ACCESS_CODE) {
    throw new Error(
      "Staging Playwright tests require PLAYWRIGHT_STAGING_ACCESS_CODE or STAGING_AUTH."
    );
  }

  const accessInput = getAccessCodeInput(page);

  await accessInput.waitFor({ state: "visible", timeout: 5000 });
  await accessInput.fill(STAGING_ACCESS_CODE);
  await accessInput.press("Enter");
  await page
    .waitForURL((url) => !isAccessPath(url), { timeout: 10000 })
    .catch(() => undefined);

  if (await isAccessGateVisible(page)) {
    if (!isStagingPage(page)) {
      return;
    }

    await goto("/", { waitUntil: "domcontentloaded" });
  }

  if (await isAccessGateVisible(page)) {
    throw new Error("Staging access gate did not unlock.");
  }
}

function isAccessPath(url: URL) {
  return url.pathname === "/access" || url.pathname.startsWith("/access/");
}

function isAccessUrl(url: string) {
  try {
    return isAccessPath(new URL(url));
  } catch {
    return url.includes("/access");
  }
}

function isStagingPage(page: Page) {
  try {
    return new URL(page.url()).hostname === STAGING_HOSTNAME;
  } catch {
    return false;
  }
}

async function isAccessGateVisible(page: Page) {
  if (isAccessUrl(page.url())) {
    return true;
  }

  return getAccessCodeInput(page)
    .isVisible({ timeout: 500 })
    .catch(() => false);
}

function shouldUnlockStaging(baseURL?: string) {
  if (!baseURL) {
    return false;
  }

  try {
    return new URL(baseURL).hostname === STAGING_HOSTNAME;
  } catch {
    return false;
  }
}

type DevRouteFixtures = {
  /** Routes a local dev server compiles before the test starts. */
  devRoutes: readonly string[];
  compiledDevRoutes: void;
};

const test = base.extend<DevRouteFixtures>({
  devRoutes: [[], { option: true }],
  compiledDevRoutes: [
    async ({ playwright, baseURL, devRoutes }, use, testInfo) => {
      await compileDevRoutes(playwright.request, baseURL, devRoutes, testInfo);
      await use();
    },
    { auto: true, timeout: DEV_ROUTE_WARMUP_TIMEOUT_MS },
  ],
  context: async ({ context, baseURL }, runTest, testInfo) => {
    await seedStagingAccessCookie(context, baseURL);
    await installSurfaceSimulation(context, testInfo.project.name, baseURL);
    const guard = await installReadonlyMutationGuard(context, baseURL);

    await runTest(context);

    guard.assertNoBlockedRequests();
  },
  page: async ({ page, baseURL }, runTest, testInfo) => {
    const diagnostics = attachPageDiagnostics(page);
    const detachMuseumDiagnostics = testInfo.file.includes("/museum/")
      ? await attachMuseumMediaDiagnostics(page, diagnostics)
      : undefined;

    if (shouldUnlockStaging(baseURL)) {
      await installStagingAccessUnlock(page);
    }

    await runTest(page);

    await detachMuseumDiagnostics?.();
    await attachPageDiagnosticsArtifact(testInfo, diagnostics);
    assertNoPageErrors(diagnostics);
  },
});

export { expect } from "@playwright/test";
export {
  assertNoConsoleErrors,
  assertNoPageErrors,
  captureSafeScreenshot,
  expectNoHorizontalOverflow,
  waitForRouteReady,
} from "./support/pageAssertions";
export {
  expectAxeClean,
  getUnexpectedAxeViolations,
  summarizeAxeViolations,
  validateAxeAllowances,
  WCAG_22_AA_TAGS,
  type AxeViolationAllowance,
} from "./support/a11yAssertions";
export {
  expectActiveOptionIndicator,
  expectFocusedLinksShowIndicator,
  expectKeyboardFocusIndicator,
  expectKeyboardFocusOutline,
  expectKeyboardFocusVisibleWithinTabs,
  expectNoOutlineOnPointerFocus,
  getFocusedElementSummary,
  pressTab,
  type FocusSummary,
} from "./support/keyboardFocus";
export {
  getLocaleStressPaths,
  LONG_TEXT_STRESS_LOCALE,
  ROUTE_LOCALE_PARAM,
  withLocale,
} from "./support/i18nFixtures";
export {
  resolvePlaywrightTestSize,
  tagTestTitle,
  TEST_SIZE_TAGS,
} from "./support/testSizes";
export { test };
