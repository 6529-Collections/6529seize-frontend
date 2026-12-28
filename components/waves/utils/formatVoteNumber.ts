import { formatNumber, roundTo } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";

export function formatVoteNumber(
  locale: MessageLocale,
  value: number | null | undefined,
  signDisplay: "auto" | "exceptZero" = "auto"
): string {
  // Keep precision beyond the default three decimal places in projected scores.
  return formatNumber(locale, value === 0 ? 0 : value, {
    maximumSignificantDigits: 21,
    signDisplay,
  });
}

export function formatCompactVote(
  locale: MessageLocale,
  value: number
): string {
  const magnitude = Math.abs(value);
  if (magnitude < 1_000) {
    return formatNumber(locale, value === 0 ? 0 : value);
  }

  // Approval cards use fixed K/M units and round the magnitude before the sign.
  const millions = magnitude >= 1_000_000;
  const scaled = magnitude / (millions ? 1_000_000 : 1_000);
  const rounded = roundTo(scaled, 1);
  const number = formatNumber(locale, value < 0 ? -rounded : rounded);
  return `${number}${millions ? "M" : "K"}`;
}
