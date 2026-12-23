import { formatUtcDate } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";

const ISO_DATE = /^(\d{4}-\d{2}-\d{2})(?:$|T)/u;

/** The calendar day of an ISO date or time, or null when it is not one. */
export function isoDay(value: string | null | undefined): string | null {
  const day = ISO_DATE.exec(value ?? "")?.[1];
  if (day === undefined) return null;
  return formatUtcDate(DEFAULT_LOCALE, day, { year: "numeric" }) === "-"
    ? null
    : day;
}

/**
 * "18 November 2026": the Museum writes dates day first, in words, on every
 * page. Null when the value is not an ISO date, so the page shows nothing.
 */
export function museumDate(
  value: string | null | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const day = isoDay(value);
  if (day === null) return null;
  if (locale !== DEFAULT_LOCALE)
    return formatUtcDate(locale, day, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  return [
    formatUtcDate(locale, day, { day: "numeric" }),
    formatUtcDate(locale, day, { month: "long" }),
    formatUtcDate(locale, day, { year: "numeric" }),
  ].join(" ");
}
