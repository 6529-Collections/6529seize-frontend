import type { SupportedLocale } from "@/i18n/locales";
import { formatNumber } from "@/i18n/format";

export function isNotificationNumber(
  value: number | null | undefined
): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function getNotificationRatingColor(value: number): string {
  if (value > 0) return "tw-text-green";
  if (value < 0) return "tw-text-red";
  return "tw-text-iron-400";
}

export function formatSignedNotificationNumber(
  locale: SupportedLocale,
  value: number
): string {
  return formatNumber(locale, value, {
    maximumFractionDigits: 20,
    signDisplay: "exceptZero",
  });
}
