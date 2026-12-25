import { formatDecimalString, formatTime } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { museumDate } from "@/components/museum/catalogue/museumDate";

/** "15 January 2021": a mint's UTC day, as the Museum writes dates. */
export function unixDay(unix: number): string {
  return museumDate(new Date(unix * 1000).toISOString()) ?? "";
}

/** The table header already identifies the time zone. */
export function clockTime(
  unix: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return formatTime(locale, unix * 1000, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
}

export function unixTime(
  unix: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return `${clockTime(unix, locale)} UTC`;
}

/** `YYYY-MM-DD` of a UTC instant. */
export function unixIsoDay(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

/** An amount in wei as ether, exact, without trailing zeros: "0.035". */
export function etherFromWei(
  wei: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const value = BigInt(wei);
  const whole = value / 10n ** 18n;
  const fraction = (value % 10n ** 18n).toString().padStart(18, "0");
  const trimmed = fraction.replace(/0+$/u, "");
  const amount = trimmed === "" ? whole.toString() : `${whole}.${trimmed}`;
  return etherAmount(amount, locale);
}

export function etherAmount(amount: string, locale: MessageLocale): string {
  return locale === DEFAULT_LOCALE
    ? amount
    : formatDecimalString(locale, amount);
}

/** `0x1234…cdef`, for an address or hash shown in a narrow space. */
export function shortHex(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 1
    ? value
    : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
