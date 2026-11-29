"use client";

import { useCallback, useState } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";

/** How far outside the viewport a card's generator starts running. */
const NEAR_VIEW_MARGIN = "200px";

/**
 * A generative work's thumbnail: its generator running in a sandboxed frame
 * that takes no input and is hidden from assistive technology (the card's
 * link names the work). The running generator is the work itself, so it
 * shows under reduced motion too. The frame exists only while the card is
 * in view (or within 200 px of it), so a grid runs no more generators than
 * it shows.
 */
export function LiveThumbnail({
  src,
  caption,
}: Readonly<{ src: string; caption: string }>) {
  const [inView, setInView] = useState(false);

  // A ref callback with a cleanup: watch the box while it is mounted.
  const observe = useCallback((element: HTMLDivElement | null) => {
    if (element === null || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (entry !== undefined) setInView(entry.isIntersecting);
      },
      { rootMargin: NEAR_VIEW_MARGIN }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={observe}
      className="tw-relative tw-aspect-square tw-w-full tw-overflow-hidden tw-bg-black"
    >
      {inView ? (
        <iframe
          src={src}
          title={t(DEFAULT_LOCALE, "museum.catalogue.shell.live.frameTitle", {
            caption,
          })}
          aria-hidden="true"
          tabIndex={-1}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          className="tw-pointer-events-none tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      ) : null}
    </div>
  );
}
