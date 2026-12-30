import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

export function getNotificationsTitle(locale: MessageLocale): string {
  return [
    t(locale, "navigation.account.notifications"),
    t(locale, "wave.navigation.myStream"),
    t(locale, "interface.brainSettingsLabel"),
  ].join(" | ");
}
