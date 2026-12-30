"use client";

import { useCallback, useSyncExternalStore } from "react";
import { usePageVisible } from "./usePageVisibility";

// Longer delays overflow setTimeout's signed 32-bit limit.
const MAX_DELAY_MS = 2_147_483_647;
const getServerSnapshot = () => null;

/**
 * Return the most recent boundary reached, in milliseconds, or -Infinity
 * before the first one. The server and hydration defer to the client clock.
 */
export function useLatestTimeBoundary(boundaries: readonly number[]) {
  const visible = usePageVisible();
  const subscribe = useCallback(
    (onChange: () => void) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      function schedule() {
        const now = Date.now();
        const next = Math.min(...boundaries.filter((at) => at > now));
        if (Number.isFinite(next)) {
          timer = setTimeout(
            () => {
              schedule();
              onChange();
            },
            Math.min(next - now, MAX_DELAY_MS)
          );
        }
      }
      if (visible) schedule();
      return () => clearTimeout(timer);
    },
    [boundaries, visible]
  );

  const getSnapshot = () => {
    const now = Date.now();
    return Math.max(...boundaries.filter((at) => at <= now));
  };
  return useSyncExternalStore<number | null>(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );
}
