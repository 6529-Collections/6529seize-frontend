/**
 * A UTC day written as "30 Nov 2026": day, short month, year, in that
 * order, the way the validator app writes the same day.
 */
export function dayMonthYear(locale: string, ms: number): string {
  const parts = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("day")} ${part("month")} ${part("year")}`;
}
