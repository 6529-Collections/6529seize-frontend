import type { Time } from "@/helpers/time";
import { formatDate } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";

export function getDateTimeString(
  time: Time,
  local_timezone: boolean,
  locale: SupportedLocale = DEFAULT_LOCALE
) {
  // Preserve the original compact schedule for US English. Keep both the local
  // and UTC views on a 24-hour clock when rendering the selected language.
  if (locale !== DEFAULT_LOCALE) {
    return formatDate(locale, time.toDate(), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      ...(local_timezone ? {} : { timeZone: "UTC" }),
    });
  }
  if (local_timezone) {
    return time.toLocaleDateTimeString();
  }

  const d = time.toIsoDateString();
  const t = time.toIsoTimeString().split(" ")[0];

  return `${d} ${t?.slice(0, 5)}`;
}
