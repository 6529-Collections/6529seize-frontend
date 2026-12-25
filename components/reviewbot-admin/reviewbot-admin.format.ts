import { formatUtcDateTime } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export function formatDateTime(
  value: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const formatted = formatUtcDateTime(locale, value);
  return formatted === "-"
    ? t(locale, "reviewbotUsage.values.unknown")
    : formatted;
}
