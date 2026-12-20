import { selectCountKey } from "@/i18n/count-key";
import { formatEther } from "viem";

import { formatDate, formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";

/**
 * The edition auction's rule for how many editions a sale sells, for the sale's breadth
 * margin (out of 100,000). A margin of zero leaves only ties to break. A margin under 1%
 * keeps its decimals, so it never reads as "within 0%".
 */
export function editionCountRule(marginShare: number, locale: SupportedLocale): string {
  if (marginShare === 0) return t(locale, "streamSepolia.ed.whyRuleTie");
  const margin = formatNumber(locale, marginShare / 1000, { maximumFractionDigits: 3 });
  return t(locale, "streamSepolia.ed.whyRule", { margin });
}

/** An ETH amount with up to six decimals (eight below 0.001), in the viewer's number format. */
export function formatEth(wei: bigint, locale: SupportedLocale): string {
  const value = Number(formatEther(wei));
  return formatNumber(locale, value, {
    maximumFractionDigits: value !== 0 && Math.abs(value) < 0.001 ? 8 : 6,
  });
}

/** A file size in KB below 1 MB, else in MB with one decimal (1,024 bytes to the KB, as the limits here count). */
export function formatBytes(bytes: number, locale: SupportedLocale): string {
  if (bytes < 1_048_576) return t(locale, "streamSepolia.size.kb", { size: formatInteger(locale, Math.ceil(bytes / 1024)) });
  // Rounded down, so a limit is never shown larger than it is.
  const tenths = Math.floor((bytes / 1_048_576) * 10) / 10;
  return t(locale, "streamSepolia.size.mb", { size: formatNumber(locale, tenths, { maximumFractionDigits: 1 }) });
}

export function formatCount(value: number | bigint, locale: SupportedLocale): string {
  return formatInteger(locale, Number(value));
}

/** A share given in percent (6.529 -> "6.529%"), keeping up to three decimals. */
export function formatShare(percent: number, locale: SupportedLocale): string {
  return formatPercent(locale, percent / 100, 3);
}

/**
 * A countdown in days and hours, hours and minutes, minutes and seconds, or seconds:
 * "2h 05m", "4m 09s", "12s".
 */
export function formatDuration(seconds: number, locale: SupportedLocale): string {
  const total = Math.max(0, Math.ceil(seconds));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const secs = total % 60;
  const two = (value: number) => String(value).padStart(2, "0");
  if (days > 0) {
    return t(locale, "streamSepolia.time.daysHours", { days, hours });
  }
  if (hours > 0) {
    return t(locale, "streamSepolia.time.hoursMinutes", { hours, minutes: two(minutes) });
  }
  if (minutes > 0) {
    return t(locale, "streamSepolia.time.minutesSeconds", { minutes, seconds: two(secs) });
  }
  return t(locale, "streamSepolia.time.seconds", { seconds: secs });
}

/**
 * A length of time stated as a term ("1 hour", "15 minutes", "1 hour 30 minutes"):
 * whole units, no seconds column, for sale terms rather than a countdown.
 */
export function formatSpan(seconds: number, locale: SupportedLocale): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const parts: string[] = [];
  if (hours > 0) parts.push(t(locale, selectCountKey(locale, hours, { one: "streamSepolia.span.hour", other: "streamSepolia.span.hours", few: "streamSepolia.span.hoursFew" }), { hours }));
  if (minutes > 0) {
    parts.push(t(locale, selectCountKey(locale, minutes, { one: "streamSepolia.span.minute", other: "streamSepolia.span.minutes", few: "streamSepolia.span.minutesFew" }), { minutes }));
  }
  if (parts.length === 0) return formatDuration(total, locale);
  return parts.join(" ");
}

/**
 * A moment in the viewer's locale and time zone, with the day, month and the
 * zone's name, such as "6 Dec, 04:01 UTC": a weekday alone does not say which
 * week, and a time without a zone does not say whose.
 */
export function formatClock(unixSeconds: number | bigint, locale: SupportedLocale): string {
  return formatDate(locale, new Date(Number(unixSeconds) * 1000), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function sepoliaTxUrl(hash: string): string {
  return `https://sepolia.etherscan.io/tx/${hash}`;
}

export function sepoliaAddressUrl(address: string): string {
  return `https://sepolia.etherscan.io/address/${address}`;
}
