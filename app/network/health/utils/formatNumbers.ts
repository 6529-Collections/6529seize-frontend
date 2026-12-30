import { formatNumber } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";

export function formatCompactNumber(
  locale: MessageLocale,
  value: number,
  signed = false
): string {
  const magnitude = Math.abs(value);
  return formatNumber(locale, value, {
    ...(magnitude >= 1_000 && {
      notation: "compact",
      maximumFractionDigits: magnitude >= 1_000_000_000 ? 2 : 1,
    }),
    signDisplay: signed ? "always" : "auto",
  });
}

export function formatPercent(
  locale: MessageLocale,
  value: number | null
): string {
  if (value === null)
    return locale === "en-US" || locale === "en-GB" ? "N/A" : "—";
  // The API supplies percent points, but Intl formats a ratio.
  return formatNumber(locale, value / 100, {
    style: "percent",
    maximumFractionDigits: 0,
    signDisplay: "always",
  });
}
