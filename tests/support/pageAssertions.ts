import {
  expect,
  type Page,
  type Request,
  type TestInfo,
} from "@playwright/test";

import {
  attachRedactedTextArtifact,
  sanitizeArtifactName,
} from "./artifactRedaction";
export {
  assertNoConsoleErrors,
  assertNoFailedResponses,
  assertNoPageErrors,
  type PageDiagnostics,
} from "./consoleDiagnostics";
import {
  formatMainFrameNavigation,
  formatNavigationCancelledFetch,
  networkEvidenceUrl,
  reportNavigationCancelledFetches,
  type MainFrameNavigation,
  type PageDiagnostics,
} from "./consoleDiagnostics";

type PendingNavigation = {
  request: Request;
  navigation: MainFrameNavigation;
  responded: boolean;
};

function isMainFrameNavigation(page: Page, request: Request) {
  if (!request.isNavigationRequest()) {
    return false;
  }
  try {
    return request.frame() === page.mainFrame();
  } catch {
    // Playwright throws when the request's frame does not exist yet.
    return false;
  }
}

export function attachPageDiagnostics(page: Page): PageDiagnostics {
  const diagnostics: PageDiagnostics = {
    consoleErrors: [],
    failedResponses: [],
    mainFrameNavigations: [],
    networkFailures: [],
    pageErrors: [],
    pageErrorsDuringNavigation: [],
  };
  // The main-frame document navigation between its request and its commit or
  // failure; page errors in that window are recorded with it.
  let pendingNavigation: PendingNavigation | null = null;

  page.on("request", (request) => {
    if (!isMainFrameNavigation(page, request)) {
      return;
    }
    const now = new Date().toISOString();
    const url = networkEvidenceUrl(request.url());
    if (
      pendingNavigation !== null &&
      request.redirectedFrom() === pendingNavigation.request
    ) {
      // A redirect hop continues the same navigation.
      pendingNavigation.request = request;
      pendingNavigation.navigation.url = url;
      pendingNavigation.responded = false;
      return;
    }
    if (pendingNavigation !== null) {
      pendingNavigation.navigation.supersededAt = now;
    }
    const navigation: MainFrameNavigation = { url, requestedAt: now };
    diagnostics.mainFrameNavigations?.push(navigation);
    pendingNavigation = { request, navigation, responded: false };
  });

  page.on("response", (response) => {
    if (
      pendingNavigation !== null &&
      response.request() === pendingNavigation.request
    ) {
      pendingNavigation.responded = true;
    }
  });

  page.on("framenavigated", (frame) => {
    // Same-document navigations fire this too. Only the pending document, at
    // its URL and after its response, commits the navigation. A same-document
    // navigation to that same path after the response still ends the window
    // early, which can only forgive less.
    if (
      pendingNavigation === null ||
      frame !== page.mainFrame() ||
      !pendingNavigation.responded ||
      networkEvidenceUrl(frame.url()) !== pendingNavigation.navigation.url
    ) {
      return;
    }
    pendingNavigation.navigation.committedAt = new Date().toISOString();
    pendingNavigation = null;
  });

  page.on("console", (message) => {
    if (message.type() !== "error") {
      return;
    }
    diagnostics.consoleErrors.push(message.text());
  });

  page.on("pageerror", (error) => {
    const pageError = error.stack || error.message;
    if (pendingNavigation !== null) {
      diagnostics.pageErrorsDuringNavigation?.push({
        index: diagnostics.pageErrors.length,
        pageError,
        navigation: pendingNavigation.navigation,
      });
    }
    diagnostics.pageErrors.push(pageError);
  });

  page.on("response", (response) => {
    if (response.status() < 500) {
      return;
    }
    diagnostics.failedResponses?.push(
      `${response.status()} ${response.request().method()} ${response.url()}`
    );
    diagnostics.networkFailures?.push(
      `${new Date().toISOString()} HTTP ${response.status()} ${response.request().method()} ${response.request().resourceType()} ${networkEvidenceUrl(response.url())}`
    );
  });

  page.on("requestfailed", (request) => {
    // Transport failures have no HTTP response. Keep these as evidence rather
    // than a new assertion: navigation cancellations and guard aborts are normal.
    const failedAt = new Date().toISOString();
    diagnostics.networkFailures?.push(
      `${failedAt} ${request.failure()?.errorText ?? "unknown transport failure"} ${request.method()} ${request.resourceType()} ${networkEvidenceUrl(request.url())}`
    );
    if (pendingNavigation?.request === request) {
      pendingNavigation.navigation.failedAt = failedAt;
      pendingNavigation = null;
    }
  });

  return diagnostics;
}

/**
 * Attaches `playwright-page-diagnostics.txt`, or
 * `playwright-page-diagnostics-<label>.txt` for one of several pages. Call it
 * before `assertNoPageErrors`, which then forgives exactly what the file
 * lists, and nothing if the file could not be attached.
 */
export async function attachPageDiagnosticsArtifact(
  testInfo: TestInfo,
  diagnostics: PageDiagnostics,
  label?: string
) {
  const forgiven = reportNavigationCancelledFetches(diagnostics);
  if (
    diagnostics.consoleErrors.length === 0 &&
    (diagnostics.failedResponses?.length ?? 0) === 0 &&
    (diagnostics.networkFailures?.length ?? 0) === 0 &&
    diagnostics.pageErrors.length === 0
  ) {
    return;
  }

  const fileName =
    label === undefined
      ? "playwright-page-diagnostics.txt"
      : `playwright-page-diagnostics-${label}.txt`;
  const text = [
    `Playwright policy: failOnFlakyTests=${testInfo.config.failOnFlakyTests}; retries=${testInfo.project.retries}`,
    "",
    "Page errors:",
    ...diagnostics.pageErrors,
    "",
    "Console errors:",
    ...diagnostics.consoleErrors,
    "",
    "Failed responses:",
    ...(diagnostics.failedResponses ?? []),
    "",
    "Network failures (UTC observation time; URLs omit query and fragment):",
    ...(diagnostics.networkFailures ?? []),
    "",
    "Main-frame navigations (UTC; URLs omit query and fragment):",
    ...(diagnostics.mainFrameNavigations ?? []).map(formatMainFrameNavigation),
    "",
    "Page errors forgiven as WebKit fetches refused during a navigation:",
    ...forgiven.map(formatNavigationCancelledFetch),
  ].join("\n");
  try {
    await attachRedactedTextArtifact(testInfo, fileName, text);
  } catch (error) {
    // An error the file does not list is never forgiven.
    diagnostics.reportedNavigationCancelledFetches = [];
    throw error;
  }
}

export async function waitForRouteReady(
  page: Page,
  options: { readySelector?: string; timeout?: number } = {}
) {
  const timeout = options.timeout ?? 45000;
  const readySelector = options.readySelector ?? "main";

  await page.waitForLoadState("domcontentloaded", {
    timeout,
  });
  await page.locator("body").waitFor({ state: "attached", timeout });
  // Native navigation can retain an inactive main before the visible page.
  await expect(
    page.locator(readySelector).filter({ visible: true }).first()
  ).toBeVisible({ timeout });
}

export async function expectNoHorizontalOverflow(
  page: Page,
  options: { tolerancePx?: number; sampleLimit?: number } = {}
) {
  const tolerancePx = options.tolerancePx ?? 2;
  const sampleLimit = options.sampleLimit ?? 8;
  const result = await page.evaluate(
    ({ sampleLimit: limit, tolerancePx: tolerance }) => {
      const documentWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const offenders = [...document.body.querySelectorAll("*")]
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            className: String(element.getAttribute("class") || ""),
            id: String(element.getAttribute("id") || ""),
            right: Math.ceil(rect.right),
            width: Math.ceil(rect.width),
          };
        })
        .filter((item) => item.right > documentWidth + tolerance)
        .slice(0, limit);

      return {
        documentWidth,
        offenders,
        scrollWidth,
        overflowPx: scrollWidth - documentWidth,
      };
    },
    { sampleLimit, tolerancePx }
  );

  expect(
    result.overflowPx,
    `Expected no horizontal overflow. Offenders: ${JSON.stringify(
      result.offenders
    )}`
  ).toBeLessThanOrEqual(tolerancePx);
}

export async function captureSafeScreenshot(
  page: Page,
  testInfo: TestInfo,
  name: string
) {
  const fileName = `${sanitizeArtifactName(name) || "screenshot"}.png`;
  const path = testInfo.outputPath(fileName);
  await page.screenshot({ fullPage: true, path });
  await testInfo.attach(fileName, {
    contentType: "image/png",
    path,
  });
}
