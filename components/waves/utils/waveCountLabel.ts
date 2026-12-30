import { selectPluralCategory } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import "@/i18n/namespaces/wave-stream-controls";

export function waveCountLabel(
  locale: MessageLocale,
  label: "voters" | "profileDrops",
  count: number | null | undefined
): string {
  const category =
    typeof count === "number" ? selectPluralCategory(locale, count) : "other";
  const form =
    category === "one" || category === "few" || category === "many"
      ? category
      : "other";

  return label === "voters"
    ? t(locale, `waveDropControls.voters.${form}`)
    : t(locale, `waveStreamControls.profileDrops.${form}`);
}
