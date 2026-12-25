import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { formatInteger, formatPercent, formatUtcDate } from "@/i18n/format";

import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { etherFromWei, unixIsoDay } from "@/lib/museum/squiggle/format";
import { spelledNumber, type NumberWords } from "./numbersModel";

/* The room's number, date and price wording, in the Museum's style. */

/** "9,806": a count in figures, for labels and tables. */
export function figure(
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatInteger(locale, value);
}

function words(locale: MessageLocale = DEFAULT_LOCALE): NumberWords {
  return {
    units: t(locale, "museum.squiggle.numbers.words.units").split(","),
    tens: t(locale, "museum.squiggle.numbers.words.tens").split(","),
    hundred: t(locale, "museum.squiggle.numbers.words.hundred"),
  };
}

/** A count in prose: words up to one hundred, figures above. */
export function proseCount(
  value: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return locale === "en-US"
    ? (spelledNumber(value, words(locale)) ?? figure(value, locale))
    : figure(value, locale);
}

/** "63.3%": a count's share of the whole. */
export function share(
  count: number,
  total: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatPercent(locale, total > 0 ? count / total : 0, 1);
}

/** "6,331 · 63.3%". */
export function countShare(
  count: number,
  total: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, "museum.squiggle.numbers.countShare", {
    count: figure(count, locale),
    share: share(count, total, locale),
  });
}

/** "0.0069 ETH". */
export function ether(
  wei: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, "museum.squiggle.numbers.ether", {
    amount: etherFromWei(wei, locale),
  });
}

function part(
  unix: number,
  options: Intl.DateTimeFormatOptions,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatUtcDate(locale, unixIsoDay(unix), options);
}

/** "16 Jan", or "1 Jan 2021" with the year. */
export function shortDay(
  unix: number,
  withYear = false,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (locale !== DEFAULT_LOCALE) {
    return part(
      unix,
      {
        day: "numeric",
        month: "short",
        ...(withYear ? { year: "numeric" } : {}),
      },
      locale
    );
  }
  const values = {
    day: part(unix, { day: "numeric" }, locale),
    month: part(unix, { month: "short" }, locale),
    year: part(unix, { year: "numeric" }, locale),
  };
  return withYear
    ? t(locale, "museum.squiggle.numbers.shortDayYear", values)
    : t(locale, "museum.squiggle.numbers.shortDay", values);
}

/** "January 2021". */
export function monthYear(
  unix: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (locale !== DEFAULT_LOCALE) {
    return part(unix, { month: "long", year: "numeric" }, locale);
  }
  return t(locale, "museum.squiggle.numbers.monthYear", {
    month: part(unix, { month: "long" }, locale),
    year: part(unix, { year: "numeric" }, locale),
  });
}

/** "2021". */
export function yearOf(
  unix: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return part(unix, { year: "numeric" }, locale);
}

export function seriesCounts(
  values: readonly number[],
  locale: MessageLocale = DEFAULT_LOCALE
): string[] {
  return values.every((value) => value <= 100)
    ? values.map((value) => proseCount(value, locale))
    : values.map((value) => figure(value, locale));
}
