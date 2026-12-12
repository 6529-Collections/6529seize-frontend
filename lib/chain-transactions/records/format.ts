import {
  formatDecimalString,
  formatUtcDate,
  formatUtcDateTime,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * Values in a record's words: amounts, figures, days and times, each in
 * the page's locale and in UTC, as the 6529 Network counts days.
 */

const DAY_MS = 86_400_000;
const DECIMALS = 18;
const UNIT = 10n ** BigInt(DECIMALS);
/** At most this many places; at least two (25.00 $fake6529). */
const SHOWN = 6;

const DAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
};

/** $fake6529 in base units, with two to six places: "25.00", "0.0006". */
export function amountText(locale: SupportedLocale, amount: bigint): string {
  const negative = amount < 0n;
  const abs = negative ? -amount : amount;
  const whole = abs / UNIT;
  let fraction = (abs % UNIT)
    .toString()
    .padStart(DECIMALS, "0")
    .slice(0, SHOWN)
    .replace(/0+$/, "");
  if (fraction.length < 2) {
    fraction = fraction.padEnd(2, "0");
  }
  return formatDecimalString(
    locale,
    `${negative ? "-" : ""}${whole.toString()}.${fraction}`
  );
}

/** A whole figure, grouped: "5,000". */
export const figureText = (locale: SupportedLocale, value: bigint): string =>
  formatDecimalString(locale, value.toString());

/** A UTC day number as its date: "Thu, Dec 10, 2026". */
export const dayText = (locale: SupportedLocale, day: bigint): string =>
  formatUtcDate(locale, Number(day) * DAY_MS, DAY_FORMAT);

/** A time in ms as its UTC date and time. */
export const msText = (locale: SupportedLocale, ms: bigint): string =>
  formatUtcDateTime(locale, Number(ms));

/**
 * The latest second NFT delegations take as a date (1 Jan 4000, the
 * delegation contract's "never"); at or past it, or 0, there is no end.
 */
export const NEVER_SECONDS = 64_060_588_800n;

/** Whether a time in seconds is a real end, not "never". */
export const endsAt = (seconds: bigint): boolean =>
  seconds > 0n && seconds < NEVER_SECONDS;

/** A time in seconds as its UTC date and time. */
export const secondsText = (locale: SupportedLocale, seconds: bigint): string =>
  formatUtcDateTime(locale, Number(seconds) * 1000);

/** A day number or time the page can write as a date. */
export const isDay = (value: bigint): boolean =>
  value > 0n && value < 3_000_000n;
export const isMs = (value: bigint): boolean =>
  value > 0n && value < 253_402_300_800_000n;
