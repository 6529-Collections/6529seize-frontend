/** 6529 Mobile adds `6529Mobile/<version>` to its user agent. */
const MOBILE_APP_USER_AGENT = /\b6529Mobile\/\d/;

/**
 * 6529 Mobile opens other hosts in the system browser, and this one
 * redirects to the same path on 6529.io. The app uses it for links to these
 * docs (helpers/browserOnlyLinks.ts in the app).
 */
const PRODUCTION_ORIGIN = "https://6529.io";
const BROWSER_ORIGIN = "https://www.6529.io";

/** Whether the docs are showing inside 6529 Mobile. */
export function isMobileAppUserAgent(userAgent: string): boolean {
  return MOBILE_APP_USER_AGENT.test(userAgent);
}

/**
 * The app page that linked to the docs, or the app's home page when there is
 * no referrer or it is another docs page.
 */
export function getReturnUrl(
  referrer: string,
  origin: string,
  basePath: string
): string {
  try {
    const url = new URL(referrer);
    const isDocsPage =
      url.pathname === basePath || url.pathname.startsWith(`${basePath}/`);
    if (url.origin === origin && !isDocsPage) {
      return url.href;
    }
  } catch {
    // No referrer.
  }
  return "/";
}

/**
 * The URL that opens `path` (with any query and hash) in the phone's browser,
 * or null where there is no browser host: only production has one.
 */
export function getBrowserUrl(origin: string, path: string): string | null {
  return origin === PRODUCTION_ORIGIN ? `${BROWSER_ORIGIN}${path}` : null;
}
