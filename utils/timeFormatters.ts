import {
  LOCAL_DISPLAY_TIME_ZONE,
  withDisplayTimeZoneDate,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

export type ShortCountdownFormatter = (
  hours: number,
  minutes: number
) => string;

/**
 * Format timestamp into readable countdown or date
 * @param timestamp Future timestamp in milliseconds or null
 * @param zone Display time zone for the date shown a week or more ahead
 * @param formatShort Optional full message for countdowns shorter than a day
 * @param now Reference time supplied by a ticking component
 * @returns Formatted string for display
 */
export function formatCountdown(
  timestamp: number | null,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE,
  formatShort?: ShortCountdownFormatter,
  now: number = Date.now()
): string {
  if (timestamp === null) return "";

  const timeRemaining = timestamp - now;

  // Already passed
  if (timeRemaining <= 0) return "Now";

  // Less than a day
  if (timeRemaining < 24 * 60 * 60 * 1000) {
    const hours = Math.floor(timeRemaining / (60 * 60 * 1000));
    const minutes = Math.floor(
      (timeRemaining % (60 * 60 * 1000)) / (60 * 1000)
    );

    if (formatShort) return formatShort(hours, minutes);
    if (hours === 0) return `in ${minutes}m`;
    return `in ${hours}h ${minutes}m`;
  }

  // Less than a week
  if (timeRemaining < 7 * 24 * 60 * 60 * 1000) {
    const days = Math.floor(timeRemaining / (24 * 60 * 60 * 1000));
    const hours = Math.floor(
      (timeRemaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000)
    );

    return `in ${days}d ${hours}h`;
  }

  // Format as date for distant future; the day follows the display zone
  return new Date(timestamp).toLocaleDateString(
    undefined,
    withDisplayTimeZoneDate(zone, {
      month: "short",
      day: "numeric",
    })
  );
}

// Keep the unit independent of its displayed label. Narrow units in the
// selected language can be several characters or use non-Latin text.
export function getCountdownUnits(timestampSeconds: number) {
  const remaining = Math.max(
    0,
    Math.floor((timestampSeconds * 1000 - Date.now()) / 1000)
  );
  const parts = [
    { unit: "day", value: Math.floor(remaining / 86400) },
    { unit: "hour", value: Math.floor((remaining % 86400) / 3600) },
    { unit: "minute", value: Math.floor((remaining % 3600) / 60) },
    { unit: "second", value: remaining % 60 },
  ] as const;
  return parts.filter(({ unit, value }) => unit === "second" || value > 0);
}
