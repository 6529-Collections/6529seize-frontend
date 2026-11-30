"use client";

import { useEffect, useState } from "react";

/**
 * One link back to the section chips. It appears once the chips have scrolled
 * out of view, so it never covers them or the filter beside them, and then
 * stays in view while the page scrolls.
 */
export function SectionsControl({
  href,
  label,
  accessibleName,
}: Readonly<{ href: `#${string}`; label: string; accessibleName: string }>) {
  // Hidden on the server and on first render: the page opens at the chips.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const chips = document.getElementById(href.slice(1));
    // Without the chips or an observer the control stays hidden; the chips
    // are still at the top of the page.
    if (chips === null || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setShown(entry !== undefined && !entry.isIntersecting);
    });
    observer.observe(chips);
    return () => observer.disconnect();
  }, [href]);
  return (
    <p className="tw-pointer-events-none tw-sticky tw-bottom-4 tw-z-10 tw-m-0 tw-mt-10 tw-flex tw-justify-end">
      {shown ? (
        <a
          href={href}
          aria-label={accessibleName}
          className="hover:tw-text-primary-200 tw-pointer-events-auto tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950/95 tw-px-4 tw-text-sm tw-text-iron-100 tw-no-underline tw-shadow-lg tw-shadow-black/60 hover:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          <span aria-hidden="true">↑</span>
          {label}
        </a>
      ) : null}
    </p>
  );
}
