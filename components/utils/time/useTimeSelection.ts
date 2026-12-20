"use client";
import { useMemo, useState } from "react";
import { Time } from "@/helpers/time";
import { getExpiryMillis, TimeMode } from "./common-time-select.helpers";

function durationFromTime(millis: number | null) {
  const value =
    millis !== null
      ? Number(Time.millis(millis).diffFromNow().toHours().toFixed(0))
      : 0;
  return { value, exactExpiry: millis };
}

export function useTimeSelection(
  initialTime: number | null,
  controlledMode?: TimeMode,
  onModeChange?: (mode: TimeMode) => void
) {
  const [duration, setDuration] = useState(() => durationFromTime(initialTime));
  const [localMode, setLocalMode] = useState(TimeMode.HOURS);
  const timeMode = controlledMode ?? localMode;
  const onTimeModeChange = (mode: TimeMode) => {
    if (controlledMode === undefined) setLocalMode(mode);
    onModeChange?.(mode);
  };

  // Both layouts display the same instant the form submits. Changing the
  // interface language or opening a menu must not restart the countdown.
  const expiryMillis = useMemo(() => {
    // The initial hour count is rounded for display only.
    if (timeMode === TimeMode.HOURS && duration.exactExpiry !== null) {
      return duration.exactExpiry;
    }
    return getExpiryMillis(timeMode, duration.value);
  }, [timeMode, duration]);
  const onValueChange = (value: number) => {
    if (!Object.is(value, duration.value)) {
      setDuration({ value, exactExpiry: null });
    }
  };

  return {
    reset: (millis: number | null) => setDuration(durationFromTime(millis)),
    input: {
      value: duration.value,
      onValueChange,
      timeMode,
      onTimeModeChange,
      expiryMillis,
    },
  };
}
