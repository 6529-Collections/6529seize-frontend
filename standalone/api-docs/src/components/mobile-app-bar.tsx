"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { BASE_PATH } from "@/lib/base-path";

/** 6529 Mobile adds `6529Mobile/<version>` to its user agent. */
const MOBILE_APP_USER_AGENT = /\b6529Mobile\/\d/;

/**
 * 6529 Mobile opens other hosts in the system browser, and this one
 * redirects to the same path on 6529.io. The app uses it for links to these
 * docs (helpers/browserOnlyLinks.ts in the app).
 */
const PRODUCTION_ORIGIN = "https://6529.io";
const BROWSER_ORIGIN = "https://www.6529.io";

const noSubscription = () => () => {};

function readIsInApp(): boolean {
  return MOBILE_APP_USER_AGENT.test(navigator.userAgent);
}

/** The app page that linked here, or the app's home page. */
function readReturnUrl(): string {
  try {
    const referrer = new URL(document.referrer);
    const isDocsPage =
      referrer.pathname === BASE_PATH ||
      referrer.pathname.startsWith(`${BASE_PATH}/`);
    if (referrer.origin === location.origin && !isDocsPage) {
      return referrer.href;
    }
  } catch {
    // No referrer: go to the home page.
  }
  return "/";
}

function readOrigin(): string {
  return location.origin;
}

/**
 * The docs have no app navigation. When 6529 Mobile shows them in its web
 * view, this bar leads back into the app or out to the browser.
 */
export function MobileAppBar() {
  const isInApp = useSyncExternalStore(
    noSubscription,
    readIsInApp,
    () => false
  );
  const returnUrl = useSyncExternalStore(
    noSubscription,
    readReturnUrl,
    () => "/"
  );
  const origin = useSyncExternalStore(noSubscription, readOrigin, () => "");
  const pathname = usePathname();

  if (!isInApp) return null;

  const browserUrl =
    origin === PRODUCTION_ORIGIN
      ? `${BROWSER_ORIGIN}${BASE_PATH}${pathname === "/" ? "" : pathname}`
      : null;
  const linkClass =
    "flex min-h-11 items-center rounded-full border border-fd-border bg-fd-card px-4 text-sm font-medium text-fd-foreground shadow-lg";

  return (
    <>
      {/* Keeps the end of each page clear of the bar. */}
      <div aria-hidden="true" className="h-20 shrink-0" />
      <nav
        aria-label="6529 Mobile"
        className="fixed inset-x-0 bottom-0 z-50 flex justify-center gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <a href={returnUrl} className={linkClass}>
          Back to 6529
        </a>
        {browserUrl && (
          <a href={browserUrl} className={linkClass}>
            Open in browser
          </a>
        )}
      </nav>
    </>
  );
}
