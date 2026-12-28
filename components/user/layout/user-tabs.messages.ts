import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";

type UserProfileTabsMessageKey = Extract<
  MessageKey,
  `user.profile.tabs.${string}`
>;

export function getUserProfileTabsMessage(
  key: UserProfileTabsMessageKey,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  return t(locale, key);
}
