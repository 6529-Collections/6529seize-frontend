import { useSetTitle } from "@/contexts/TitleContext";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";

export function useDownloadTitle(locale: SupportedLocale, key: MessageKey) {
  const title = t(locale, key);
  const section = t(locale, "networkBrowse.downloads.openDataHeading");
  useSetTitle(`${title} | ${section}`);
  return title;
}
