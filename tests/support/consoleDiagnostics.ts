/**
 * A main-frame document navigation, from its request to commit or failure.
 * Redirect hops update `url`; a newer navigation sets `supersededAt`.
 */
export type MainFrameNavigation = {
  url: string;
  requestedAt: string;
  committedAt?: string;
  failedAt?: string;
  supersededAt?: string;
};

/** A page error that arrived while a main-frame navigation was pending. */
export type PendingNavigationPageError = {
  /** Position of the error in `PageDiagnostics.pageErrors`. */
  index: number;
  pageError: string;
  navigation: MainFrameNavigation;
};

export type PageDiagnostics = {
  consoleErrors: string[];
  failedResponses?: string[];
  mainFrameNavigations?: MainFrameNavigation[];
  networkFailures?: string[];
  pageErrors: string[];
  pageErrorsDuringNavigation?: PendingNavigationPageError[];
  /**
   * The forgiven set as written to `playwright-page-diagnostics.txt`. Set
   * when that file is attached so the assertion forgives exactly what the
   * file lists, even if more events arrive in between.
   */
  reportedNavigationCancelledFetches?: readonly NavigationCancelledFetch[];
};

export type NavigationCancelledFetch = PendingNavigationPageError & {
  fetchUrl: string;
};

/** Origin and path only: evidence never needs credentials, query or fragment. */
export function networkEvidenceUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "[non-HTTP URL]";
    }
    return `${url.origin}${url.pathname}`;
  } catch {
    return "[invalid URL]";
  }
}

type ConsoleErrorOptions = {
  allowedConsoleErrorPatterns?: RegExp[];
};

const BENIGN_CONSOLE_ERROR_PATTERNS = [
  /Failed to load resource: the server responded with a status of (403|404)/i,
  /net::ERR_ABORTED/i,
  /^Failed to load resource: net::ERR_BLOCKED_BY_CLIENT(?:\.[a-z]+)?$/i,
  /^Analytics SDK: TypeError: Failed to fetch \(cca-lite\.coinbase\.com\)(?:\n|$)/,
];

function isBenignConsoleError(message: string) {
  return BENIGN_CONSOLE_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

function isAllowedConsoleError(message: string, options: ConsoleErrorOptions) {
  return (options.allowedConsoleErrorPatterns ?? []).some((pattern) =>
    pattern.test(message)
  );
}

export function getActionableConsoleErrors(
  diagnostics: PageDiagnostics,
  options: ConsoleErrorOptions = {}
) {
  return diagnostics.consoleErrors.filter(
    (message) =>
      !isBenignConsoleError(message) && !isAllowedConsoleError(message, options)
  );
}

const WEBKIT_CANCELLED_FETCH_ERROR =
  /^Fetch API cannot load \S+ due to access control checks\.(?:\n|$)/;
const NAVIGATION_CANCELLED_LOAD = / Load request cancelled /;
const CORS_REJECTION = /Access-Control-Allow-Origin/;

// When a navigation tears down a page, Linux WebKit can report an in-flight
// cross-origin fetch as "Fetch API cannot load <url> due to access control
// checks" even though no CORS check failed. Treat that message as a
// cancellation only when the page shows navigation-cancelled loads and no
// real CORS rejection, which WebKit always reports with an
// Access-Control-Allow-Origin console error and request failure.
function isNavigationCancelledFetch(
  pageError: string,
  diagnostics: PageDiagnostics
) {
  if (!WEBKIT_CANCELLED_FETCH_ERROR.test(pageError)) {
    return false;
  }
  const networkFailures = diagnostics.networkFailures ?? [];
  return (
    networkFailures.some((failure) =>
      NAVIGATION_CANCELLED_LOAD.test(failure)
    ) && !hasCorsRejection(diagnostics)
  );
}

function hasCorsRejection(diagnostics: PageDiagnostics) {
  return (
    (diagnostics.networkFailures ?? []).some((failure) =>
      CORS_REJECTION.test(failure)
    ) ||
    diagnostics.consoleErrors.some((message) => CORS_REJECTION.test(message))
  );
}

// The same WebKit message, matched exactly: an absolute http(s) URL, the
// exact suffix, and nothing after it but Playwright's stack frame lines.
// Without a WebKit stack trace Playwright reports only the text after the
// first colon, and an empty one leaves a trailing newline; neither matches,
// so such errors still fail.
const WEBKIT_REFUSED_FETCH_ERROR =
  /^Fetch API cannot load (https?:\/\/\S+) due to access control checks\.(?:\n {4}at [^\n]+)*$/;

// WebKit uses that message for every access-control refusal: CORS, preflight,
// redirect, Content Security Policy and subresource integrity failures. Each
// of those also logs a console error that gives the reason, matched below, or
// names the refused URL, as some redirect refusals do; those redirect
// refusals also fail their request. A fetch refused during a navigation logs
// neither.
const ACCESS_CONTROL_EVIDENCE =
  /access-control-|content security policy|cross-origin resource sharing|cross origin requests|preflight|integrity metadata/i;

function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function refusedFetchUrl(pageError: string) {
  const match = WEBKIT_REFUSED_FETCH_ERROR.exec(pageError)?.[1];
  const url = match === undefined ? null : parseHttpUrl(match);
  return url === null ? null : `${url.origin}${url.pathname}`;
}

function hasAccessControlEvidence(
  diagnostics: PageDiagnostics,
  fetchUrl: string
) {
  return [
    ...diagnostics.consoleErrors,
    ...(diagnostics.networkFailures ?? []),
  ].some(
    (line) => ACCESS_CONTROL_EVIDENCE.test(line) || line.includes(fetchUrl)
  );
}

/**
 * Linux WebKit also refuses a fetch that the outgoing document starts while a
 * main-frame navigation is pending, with the same message. Such a fetch never
 * reaches the network, so the page may show no cancelled load at all. These
 * page errors are forgiven only when they arrived between the navigation
 * request and its commit or failure, that navigation has since committed or
 * failed, and no console error or network failure gives an access-control
 * reason or names the refused URL.
 */
function getNavigationCancelledFetches(
  diagnostics: PageDiagnostics
): NavigationCancelledFetch[] {
  return (diagnostics.pageErrorsDuringNavigation ?? []).flatMap((entry) => {
    const fetchUrl = refusedFetchUrl(entry.pageError);
    const { committedAt, failedAt } = entry.navigation;
    if (
      fetchUrl === null ||
      diagnostics.pageErrors[entry.index] !== entry.pageError ||
      (committedAt === undefined && failedAt === undefined) ||
      hasAccessControlEvidence(diagnostics, fetchUrl)
    ) {
      return [];
    }
    return [{ ...entry, fetchUrl }];
  });
}

/**
 * Fixes the forgiven set that `playwright-page-diagnostics.txt` lists, so
 * `assertNoPageErrors` forgives exactly that set even if more events arrive
 * after the file is written.
 */
export function reportNavigationCancelledFetches(diagnostics: PageDiagnostics) {
  const fetches = getNavigationCancelledFetches(diagnostics);
  diagnostics.reportedNavigationCancelledFetches = fetches;
  return fetches;
}

function describeNavigationEnd(navigation: MainFrameNavigation) {
  if (navigation.committedAt !== undefined) {
    return `committed ${navigation.committedAt}`;
  }
  if (navigation.failedAt !== undefined) {
    return `failed ${navigation.failedAt}`;
  }
  return navigation.supersededAt === undefined
    ? "still pending"
    : `superseded ${navigation.supersededAt}`;
}

export function formatMainFrameNavigation(navigation: MainFrameNavigation) {
  return `${navigation.url} requested ${navigation.requestedAt} ${describeNavigationEnd(navigation)}`;
}

export function formatNavigationCancelledFetch(
  entry: NavigationCancelledFetch
) {
  return `[page-diagnostics] forgave navigation-cancelled fetch ${entry.fetchUrl} during navigation to ${formatMainFrameNavigation(entry.navigation)}`;
}

export function assertNoPageErrors(diagnostics: PageDiagnostics) {
  const navigationCancelled =
    diagnostics.reportedNavigationCancelledFetches ??
    getNavigationCancelledFetches(diagnostics);
  for (const entry of navigationCancelled) {
    // Nothing is forgiven silently: the job log shows it even when tests pass.
    console.log(formatNavigationCancelledFetch(entry));
  }
  const forgiven = new Set(navigationCancelled.map((entry) => entry.index));
  const actionable = diagnostics.pageErrors.filter(
    (pageError, index) =>
      !forgiven.has(index) &&
      !isNavigationCancelledFetch(pageError, diagnostics)
  );
  if (actionable.length === 0) {
    return;
  }

  throw new Error(
    `Unexpected browser page error(s):\n${actionable.join("\n")}`
  );
}

export function assertNoFailedResponses(diagnostics: PageDiagnostics) {
  const failedResponses = diagnostics.failedResponses ?? [];
  if (failedResponses.length === 0) {
    return;
  }

  throw new Error(
    `Unexpected browser 5xx response(s):\n${failedResponses.join("\n")}`
  );
}

export function assertNoConsoleErrors(
  diagnostics: PageDiagnostics,
  options: ConsoleErrorOptions = {}
) {
  const actionable = getActionableConsoleErrors(diagnostics, options);

  if (actionable.length === 0) {
    return;
  }

  const failedResponses = diagnostics.failedResponses ?? [];
  const responseEvidence =
    failedResponses.length === 0
      ? ""
      : `\nFailed 5xx response(s):\n${failedResponses.join("\n")}`;

  throw new Error(
    `Unexpected browser console error(s):\n${actionable.join("\n")}${responseEvidence}`
  );
}
