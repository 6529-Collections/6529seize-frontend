"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

/** A frame that has not fired load: still within its time, or past it. */
export type FrameWait = "loading" | "slow";

/**
 * A sandboxed frame (scripts only, no access to this page) that runs a
 * Chromie Squiggle. The script sizes its canvas once, from the window it
 * finds at setup, and never again, so the frame is mounted only once its
 * box has a width, and mounted afresh when that width changes (a phone
 * turned on its side, full screen): the script then draws at the new size.
 *
 * With `cover`, what it returns lies over the frame until the frame fires
 * load: `"loading"` at first, `"slow"` once `timeoutMs` has passed. A frame
 * that loads after that still replaces the cover.
 */
export function SizedFrame({
  src,
  title,
  cover,
  timeoutMs,
}: Readonly<{
  src: string;
  title: string;
  cover?: (wait: FrameWait) => ReactNode;
  timeoutMs?: number;
}>) {
  const [width, setWidth] = useState<number | null>(null);
  // The key of the frame that fired load, and of the one that ran out of time.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [slowKey, setSlowKey] = useState<string | null>(null);

  // A ref callback with a cleanup: watch the box while it is mounted.
  const observe = useCallback((element: HTMLDivElement | null) => {
    if (element === null) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const next = Math.round(element.clientWidth);
      if (next <= 0) return;
      setWidth((current) =>
        current === null || Math.abs(current - next) > 8 ? next : current
      );
    };
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 150);
    });
    observer.observe(element);
    measure();
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, []);

  const frameKey = width === null ? null : `${src}@${width}`;
  const loaded = frameKey !== null && loadedKey === frameKey;
  const watching = cover !== undefined && timeoutMs !== undefined;

  // Each frame mounted gets its own time to load.
  useEffect(() => {
    if (!watching || frameKey === null || loaded) return undefined;
    const timer = setTimeout(() => setSlowKey(frameKey), timeoutMs);
    return () => clearTimeout(timer);
  }, [watching, frameKey, loaded, timeoutMs]);

  const wait: FrameWait =
    frameKey !== null && slowKey === frameKey ? "slow" : "loading";

  return (
    <div ref={observe} className="tw-absolute tw-inset-0">
      {frameKey === null ? null : (
        <iframe
          key={frameKey}
          src={src}
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          allow="fullscreen"
          onLoad={() => setLoadedKey(frameKey)}
          className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      )}
      {cover === undefined || loaded ? null : (
        <div className="tw-absolute tw-inset-0">{cover(wait)}</div>
      )}
    </div>
  );
}
