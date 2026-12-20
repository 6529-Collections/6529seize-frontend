import type { MessageLocale } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import { formatOrdinal } from "@/helpers/format.helpers";

export function formatRank(locale: MessageLocale, rank: number): string {
  return locale === "en-US" || locale === "en-GB"
    ? formatOrdinal(rank)
    : "#" + formatInteger(locale, rank);
}
