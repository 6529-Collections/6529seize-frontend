import "@/i18n/namespaces/wave-drop-controls";
import "@/i18n/namespaces/wave-results-panel";
import { selectPluralCategory } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale } from "@/i18n/messages";

type CountFamily =
  | "waveDropControls.reactions.total"
  | "waveDropControls.reactions.more"
  | "waveResultsPanel.hiddenWinners"
  | "waveResultsPanel.winnerCount"
  | "waveResultsPanel.viewMoreCount";

export function waveCountKey(
  locale: MessageLocale,
  family: CountFamily,
  count: number
) {
  const category = selectPluralCategory(locale, count);
  const form =
    category === "one" || category === "few" || category === "many"
      ? category
      : "other";
  const key = `${family}.${form}` as const;
  // The English fallback follows English plural rules even for a missing form.
  if (getMessageLocale(locale, key) === "en-US") {
    return `${family}.${count === 1 ? "one" : "other"}` as const;
  }
  return key;
}
