import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export function formatDropForgeRetry(locale: SupportedLocale, retryAt: number) {
  return t(locale, "dropForge.walletRetryScheduled", {
    date: formatUtcDate(locale, retryAt * 1000, {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  });
}
