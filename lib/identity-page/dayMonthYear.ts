/**
 * A UTC day written as "30 Nov 2026": day, short month, year, in that
 * order, the way the validator app writes the same day.
 */
export function dayMonthYear(locale: string, ms: number): string {
  const part = partsOf(locale, ms, { year: "numeric" });
  return `${part("day")} ${part("month")} ${part("year")}`;
}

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
