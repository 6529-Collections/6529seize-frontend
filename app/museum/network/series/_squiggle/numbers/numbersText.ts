import { formatInteger, formatPercent, formatUtcDate } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { etherFromWei, unixIsoDay } from "@/lib/museum/squiggle/format";
import { spelledNumber, type NumberWords } from "./numbersModel";

/* The room's number, date and price wording, in the Museum's style. */

const locale = DEFAULT_LOCALE;

/** "9,806": a count in figures, for labels and tables. */
export function figure(value: number): string {
  return formatInteger(locale, value);
}

function words(): NumberWords {
  return {
    units: t(locale, "museum.squiggle.numbers.words.units").split(","),
    tens: t(locale, "museum.squiggle.numbers.words.tens").split(","),
    hundred: t(locale, "museum.squiggle.numbers.words.hundred"),
  };
}

/** A count in prose: words up to one hundred, figures above. */
export function proseCount(value: number): string {
  return spelledNumber(value, words()) ?? figure(value);
}

/** "63.3%": a count's share of the whole. */
export function share(count: number, total: number): string {
  return formatPercent(locale, total > 0 ? count / total : 0, 1);
}

/** "6,331 · 63.3%". */
export function countShare(count: number, total: number): string {
  return t(locale, "museum.squiggle.numbers.countShare", {
    count: figure(count),
    share: share(count, total),
  });
}

/** "0.0069 ETH". */
export function ether(wei: string): string {
  return t(locale, "museum.squiggle.numbers.ether", {
    amount: etherFromWei(wei),
  });
}

function part(unix: number, options: Intl.DateTimeFormatOptions): string {
  return formatUtcDate(locale, unixIsoDay(unix), options);
}

/** "16 Jan", or "1 Jan 2021" with the year. */
export function shortDay(unix: number, withYear = false): string {
  const values = {
    day: part(unix, { day: "numeric" }),
    month: part(unix, { month: "short" }),
    year: part(unix, { year: "numeric" }),
  };
  return withYear
    ? t(locale, "museum.squiggle.numbers.shortDayYear", values)
    : t(locale, "museum.squiggle.numbers.shortDay", values);
}

/** "January 2021". */
export function monthYear(unix: number): string {
  return t(locale, "museum.squiggle.numbers.monthYear", {
    month: part(unix, { month: "long" }),
    year: part(unix, { year: "numeric" }),
  });
}

/** "2021". */
export function yearOf(unix: number): string {
  return part(unix, { year: "numeric" });
}
