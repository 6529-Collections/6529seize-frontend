import {
  formatInteger,
  formatNumber,
  selectPluralCategory,
} from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import "@/i18n/namespaces/wave-discovery-score";
import "@/i18n/namespaces/wave-feedback";

type WaveCount =
  | "profileDisplay.wavePosts"
  | "waveDiscoveryScore.drops"
  | "waveFeedback.schedule.decisions"
  | "waveFeedback.outcomeCount";

export function formatWaveCount(
  locale: MessageLocale,
  family: WaveCount,
  value: number
): string {
  const category = selectPluralCategory(locale, value);
  const form =
    category === "one" || category === "few" || category === "many"
      ? category
      : "other";
  const count =
    family === "waveFeedback.schedule.decisions" ||
    family === "waveFeedback.outcomeCount"
      ? formatNumber(locale, value, { useGrouping: false })
      : formatInteger(locale, value);
  return t(locale, `${family}.${form}`, { count });
}
