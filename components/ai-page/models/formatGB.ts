import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import { formatNumber } from "@/i18n/format";
const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
export function formatGB(
  size: number,
  bytes?: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (size < 0.1) {
    const mb = Math.round((bytes ?? size * 1e9) / 1e6);
    return t(locale, "ai.files.size.mb", {
      size: formatNumber(locale, Math.max(1, mb)),
    });
  }
  return t(locale, "ai.files.size.gb", {
    size: formatNumber(locale, size, ONE_DECIMAL),
  });
}
