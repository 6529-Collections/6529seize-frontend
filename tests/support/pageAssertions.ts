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
  getNavigationCancelledFetches,
  networkEvidenceUrl,
  type MainFrameNavigation,
  type PageDiagnostics,
} from "./consoleDiagnostics";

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
  let pendingNavigation: {
    request: Request;
    navigation: MainFrameNavigation;
  } | null = null;

  page.on("request", (request) => {
    if (!isMainFrameNavigation(page, request)) {
      return;
    }
    const navigation: MainFrameNavigation = {
      url: networkEvidenceUrl(request.url()),
      requestedAt: new Date().toISOString(),
    };
    diagnostics.mainFrameNavigations?.push(navigation);
    pendingNavigation = { request, navigation };
  });

  page.on("framenavigated", (frame) => {
    if (pendingNavigation === null || frame !== page.mainFrame()) {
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

export async function attachPageDiagnosticsArtifact(
  testInfo: TestInfo,
  diagnostics: PageDiagnostics
) {
  if (
    diagnostics.consoleErrors.length === 0 &&
    (diagnostics.failedResponses?.length ?? 0) === 0 &&
    (diagnostics.networkFailures?.length ?? 0) === 0 &&
    diagnostics.pageErrors.length === 0
  ) {
    return;
  }

  await attachRedactedTextArtifact(
    testInfo,
    "playwright-page-diagnostics.txt",
    [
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
      ...(diagnostics.mainFrameNavigations ?? []).map(
        formatMainFrameNavigation
      ),
      "",
      "Page errors forgiven as WebKit fetches refused during a navigation:",
      ...getNavigationCancelledFetches(diagnostics).map(
        formatNavigationCancelledFetch
      ),
    ].join("\n")
  );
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
