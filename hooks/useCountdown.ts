"use client";

import { useEffect, useState } from "react";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import {
  formatCountdown,
  type ShortCountdownFormatter,
} from "@/utils/timeFormatters";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function nextTick(remaining: number): number {
  if (remaining <= HOUR) return Math.min(MINUTE, remaining);
  // Hit the hour/day boundary before switching to the shorter cadence.
  if (remaining <= 24 * HOUR) return Math.min(5 * MINUTE, remaining - HOUR);
  return Math.min(HOUR, remaining - 24 * HOUR);
}

/** The text and any urgency indicators must use the same reactive instant. */
export function useCountdownState(
  targetTime: number | null,
  formatShort?: ShortCountdownFormatter
) {
  const [now, setNow] = useState(() => Date.now());
  const zone = useDisplayTimeZone();

  useEffect(() => {
    if (targetTime === null) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      const remaining = targetTime - current;
      if (remaining > 0) {
        timer = setTimeout(tick, nextTick(remaining));
      }
    };

    // A replacement target may arrive long after the old timer stopped.
    tick();
    return () => clearTimeout(timer);
  }, [targetTime]);

  return { now, text: formatCountdown(targetTime, zone, formatShort, now) };
}

/** Text-only callers need not know how the next update is scheduled. */
export function useCountdown(
  targetTime: number | null,
  formatShort?: ShortCountdownFormatter
): string {
  return useCountdownState(targetTime, formatShort).text;
}
