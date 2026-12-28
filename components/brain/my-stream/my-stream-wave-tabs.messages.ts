import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export const getWaveTabsScrollLabel = (
  locale: SupportedLocale,
  direction: "left" | "right"
): string =>
  t(
    locale,
    direction === "left" ? "waves.tabs.scrollLeft" : "waves.tabs.scrollRight"
  );
