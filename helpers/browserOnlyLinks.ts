import { PRODUCTION_APP_ORIGIN } from "@/config/appEnvironment";

/**
 * Pages on this site that are not part of the app. The API docs are a
 * separate static site without the app's navigation, so inside 6529 Mobile
 * they would replace the app with no way back.
 */
const BROWSER_ONLY_ROUTES = ["/tools/api"] as const;

/**
 * 6529 Mobile keeps navigation to its own host in its web view and hands
 * every other host to the system. This host redirects to the same path on
 * 6529.io, so a link to it opens the page in the browser. The app claims no
 * universal links on it.
 */
const PRODUCTION_BROWSER_ORIGIN = "https://www.6529.io";

/** Whether `pathname` is a page the app opens in the browser, including the docs' `.txt` copies. */
export function isBrowserOnlyPath(pathname: string): boolean {
  return BROWSER_ONLY_ROUTES.some(
    (route) =>
      pathname === route ||
      pathname.startsWith(`${route}/`) ||
      pathname.startsWith(`${route}.`)
  );
}

/**
 * The URL that opens `href` in the system browser from 6529 Mobile, or null
 * to follow the link as usual. Only the production app has a browser host;
 * on other origins the link stays as it is.
 */
export function getBrowserOnlyLinkUrl(
  href: string,
  origin: string
): string | null {
  if (origin !== PRODUCTION_APP_ORIGIN) return null;

  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }

  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    !isBrowserOnlyPath(url.pathname)
  ) {
    return null;
  }

  return `${PRODUCTION_BROWSER_ORIGIN}${url.pathname}${url.search}${url.hash}`;
}

/**
 * Leaves the web view for `url`, a URL from getBrowserOnlyLinkUrl. 6529 Mobile
 * cancels the navigation and opens the URL in the system browser, so the app
 * stays on the current page.
 */
export function openInSystemBrowser(url: string): void {
  globalThis.location.assign(url);
}
