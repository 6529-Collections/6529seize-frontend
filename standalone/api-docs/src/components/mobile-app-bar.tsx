"use client";

import type { MouseEvent } from "react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { DocsLabel } from "@/components/docs-label";
import { BASE_PATH } from "@/lib/base-path";
import {
  getBrowserUrl,
  getReturnUrl,
  isMobileAppUserAgent,
} from "@/lib/mobile-app";

/** The bar's height plus the phone's bottom inset, with some room to spare. */
const BAR_CLEARANCE = "calc(5rem + env(safe-area-inset-bottom))";

const noSubscription = () => () => {};

function readIsInApp(): boolean {
  return isMobileAppUserAgent(navigator.userAgent);
}

function readReturnUrl(): string {
  return getReturnUrl(document.referrer, location.origin, BASE_PATH);
}

function readOrigin(): string {
  return location.origin;
}

/** Opens the current page, with its query and hash, in the phone's browser. */
function openInBrowser(event: MouseEvent<HTMLAnchorElement>) {
  const url = getBrowserUrl(
    location.origin,
    `${location.pathname}${location.search}${location.hash}`
  );
  if (!url) return;
  event.preventDefault();
  location.assign(url);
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

  // Scrolling to a focused element or an anchor stops short of the bar.
  useEffect(() => {
    if (!isInApp) return;
    const root = document.documentElement;
    const previous = root.style.scrollPaddingBottom;
    root.style.scrollPaddingBottom = BAR_CLEARANCE;
    return () => {
      root.style.scrollPaddingBottom = previous;
    };
  }, [isInApp]);

  if (!isInApp) return null;

  const browserUrl = getBrowserUrl(
    origin,
    `${BASE_PATH}${pathname === "/" ? "" : pathname}`
  );
  const linkClass =
    "flex min-h-11 min-w-0 items-center rounded-full border border-fd-border bg-fd-card px-4 py-1 text-sm font-medium text-fd-foreground shadow-lg [overflow-wrap:anywhere]";

  return (
    <>
      {/* Keeps the end of each page clear of the bar. */}
      <div
        aria-hidden="true"
        className="shrink-0"
        style={{ height: BAR_CLEARANCE }}
      />
      {/* z-30 keeps the bar under the docs' mobile menu (z-40) and search (z-50). */}
      <nav
        aria-label="6529 Mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-center gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <a href={returnUrl} className={linkClass}>
          <DocsLabel name="apiDocs.backToApp" />
        </a>
        {browserUrl && (
          <a href={browserUrl} onClick={openInBrowser} className={linkClass}>
            <DocsLabel name="apiDocs.openInBrowser" />
          </a>
        )}
      </nav>
    </>
  );
}
