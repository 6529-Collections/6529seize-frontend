import { formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

export const formatWaveIntervalUnit = (
  locale: SupportedLocale,
  value: number,
  unit: "day" | "hour" | "minute" | "second"
): string =>
  formatNumber(locale, value, {
    style: "unit",
    unit,
    unitDisplay: "narrow",
    useGrouping: false,
  });
