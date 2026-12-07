"use client";

import { useCallback, useState } from "react";

/**
 * A sandboxed frame (scripts only, no access to this page) that runs a
 * Chromie Squiggle. The script sizes its canvas once, from the window it
 * finds at setup, and never again, so the frame is mounted only once its
 * box has a width, and mounted afresh when that width changes (a phone
 * turned on its side, full screen): the script then draws at the new size.
 */
export function SizedFrame({
  src,
  title,
  lazy = false,
}: Readonly<{ src: string; title: string; lazy?: boolean }>) {
  const [width, setWidth] = useState<number | null>(null);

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

  const loading = lazy ? { loading: "lazy" as const } : {};

  return (
    <div ref={observe} className="tw-absolute tw-inset-0">
      {width === null ? null : (
        <iframe
          key={`${src}@${width}`}
          src={src}
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          allow="fullscreen"
          {...loading}
          className="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-border-0"
        />
      )}
    </div>
  );
}
