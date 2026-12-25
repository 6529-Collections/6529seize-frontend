import type { SupportedLocale } from "@/i18n/locales";
import { formatNumber } from "@/i18n/format";
import { formatLargeNumber } from "@/helpers/Helpers";

export function memberMetrics(locale: SupportedLocale, tdh: number) {
  const formattedTdh =
    locale === "en-US" || locale === "en-GB"
      ? formatLargeNumber(tdh, locale)
      : formatNumber(locale, tdh, {
          notation: "compact",
          maximumFractionDigits: 1,
        });
  const metric = (value: number) =>
    value === 0
      ? "-"
      : formatNumber(locale, value, { maximumFractionDigits: 20 });
  return { formattedTdh, metric };
}
