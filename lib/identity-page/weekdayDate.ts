/**
 * A UTC day with its weekday: "Sun 1 Nov 2026", or "Thu 10 Dec" without
 * the year, as both pages write a validator's and a TDH day.
 */
export function weekdayDate(
  locale: string,
  ms: number,
  withYear = true
): string {
  const part = partsOf(locale, ms, {
    weekday: "short",
    ...(withYear ? { year: "numeric" as const } : {}),
  });
  return [
    part("weekday"),
    part("day"),
    part("month"),
    withYear ? part("year") : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** The words weekdayDate writes for a day without its year. */
export interface WeekdayDateNames {
  /** Sunday to Saturday. */
  readonly weekdays: readonly string[];
  /** A two-digit day, the 28th. */
  readonly day: string;
  /** January to December. */
  readonly months: readonly string[];
}

/**
 * Every weekday and month weekdayDate can write without the year, and a
 * two-digit day, in its order: weekday, day, month.
 */
export function weekdayDateNames(locale: string): WeekdayDateNames {
  const at = (ms: number) => partsOf(locale, ms, { weekday: "short" });
  return {
    // 4 to 10 January 2026 run from Sunday to Saturday.
    weekdays: Array.from({ length: 7 }, (_, i) =>
      at(Date.UTC(2026, 0, 4 + i))("weekday")
    ),
    day: at(Date.UTC(2026, 0, 28))("day"),
    months: Array.from({ length: 12 }, (_, month) =>
      at(Date.UTC(2026, month, 28))("month")
    ),
  };
}

function partsOf(
  locale: string,
  ms: number,
  extra: Intl.DateTimeFormatOptions
): (type: Intl.DateTimeFormatPartTypes) => string {
  const parts = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    ...extra,
  }).formatToParts(ms);
  return (type) => parts.find((entry) => entry.type === type)?.value ?? "";
}
