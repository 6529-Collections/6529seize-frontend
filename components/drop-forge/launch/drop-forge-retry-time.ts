import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

export function formatDropForgeActionTime(
  locale: SupportedLocale,
  seconds: number,
  includeYear = false
) {
  return formatDate(locale, seconds * 1000, {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {}),
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function formatDropForgeRetry(locale: SupportedLocale, retryAt: number) {
  return t(locale, "dropForge.walletRetryScheduled", {
    date: formatDropForgeActionTime(locale, retryAt, true),
  });
}
