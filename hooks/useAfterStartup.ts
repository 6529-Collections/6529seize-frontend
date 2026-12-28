"use client";

import { useEffect, useState } from "react";

import { runWhenIdle } from "@/components/utils/lazy-load/runWhenIdle";

const STARTUP_DELAY_MS = 2000;

/**
 * Turns true once, when the page has loaded, two seconds have passed and the
 * browser is idle. Stays false while disabled.
 */
export function useAfterStartup(enabled: boolean): boolean {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      timer = setTimeout(() => {
        runWhenIdle(() => {
          if (!cancelled) setIsReady(true);
        });
      }, STARTUP_DELAY_MS);
    };

    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }

    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, [enabled]);

  return enabled && isReady;
}
