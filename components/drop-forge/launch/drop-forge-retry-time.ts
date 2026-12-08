import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export function formatDropForgeRetry(locale: SupportedLocale, retryAt: number) {
  return t(locale, "dropForge.walletRetryScheduled", {
    date: formatDate(locale, retryAt * 1000, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }),
  });
}
