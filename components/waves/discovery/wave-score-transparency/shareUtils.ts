import "@/i18n/namespaces/wave-discovery-score";
import type { DisplayTimeZone } from "@/lib/display-time-zone/displayTimeZone";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveScore } from "@/generated/models/ApiWaveScore";
import type { ApiWaveScoreFormula } from "@/generated/models/ApiWaveScoreFormula";
import type { ApiWaveScoreQualityGate } from "@/generated/models/ApiWaveScoreQualityGate";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import "@/i18n/namespaces/profile-rep";
import { t } from "@/i18n/messages";

import {
  formatInteger,
  formatPenalty,
  formatScore,
  formatTimestamp,
  formatWeight,
  getCurrentOrigin,
  getWaveDisplayHandle,
} from "./scoreUtils";
import type { CalculationRow } from "./types";

export const SHARE_STATUS = {
  IDLE: "idle",
  COPIED: "copied",
  COPY_ERROR: "copy-error",
  SCREENSHOT_LOADING: "screenshot-loading",
  SCREENSHOT_READY: "screenshot-ready",
  SCREENSHOT_ERROR: "screenshot-error",
} as const;

export type ShareStatus = (typeof SHARE_STATUS)[keyof typeof SHARE_STATUS];

type OptionalClipboardNavigator = {
  readonly clipboard?: {
    readonly writeText?: (text: string) => Promise<void>;
  };
};

export const getClipboardNavigator = ():
  | OptionalClipboardNavigator
  | undefined => {
  if (globalThis.window !== undefined) {
    return globalThis.window.navigator as OptionalClipboardNavigator;
  }
  return globalThis.navigator as OptionalClipboardNavigator | undefined;
};

export function getShareStatusMessage(
  status: ShareStatus,
  locale: SupportedLocale
): string {
  switch (status) {
    case SHARE_STATUS.COPIED:
      return t(locale, "waveDiscoveryScore.labels.copied");
    case SHARE_STATUS.COPY_ERROR:
      return t(locale, "waveDiscoveryScore.labels.copyError");
    case SHARE_STATUS.SCREENSHOT_LOADING:
      return t(locale, "waveDiscoveryScore.labels.preparing");
    case SHARE_STATUS.SCREENSHOT_READY:
      return t(locale, "waveDiscoveryScore.labels.downloaded");
    case SHARE_STATUS.SCREENSHOT_ERROR:
      return t(locale, "waveDiscoveryScore.labels.screenshotError");
    case SHARE_STATUS.IDLE:
      return "";
  }
}

export function getWaveScoreScreenshotName(waveName: string): string {
  const slugCharacters: string[] = [];
  let lastWasSeparator = true;

  for (const character of waveName.toLowerCase()) {
    const codePoint = character.codePointAt(0) ?? 0;
    const isDigit = codePoint >= 48 && codePoint <= 57;
    const isLowercaseLetter = codePoint >= 97 && codePoint <= 122;

    if (isDigit || isLowercaseLetter) {
      slugCharacters.push(character);
      lastWasSeparator = false;
    } else if (!lastWasSeparator && slugCharacters.length < 48) {
      slugCharacters.push("-");
      lastWasSeparator = true;
    }

    if (slugCharacters.length >= 48) {
      break;
    }
  }

  if (slugCharacters.at(-1) === "-") {
    slugCharacters.pop();
  }

  const slug = slugCharacters.join("");
  return `${slug || "wave"}-score-analysis.png`;
}

export function buildWaveScoreMarkdown({
  locale,
  wave,
  waveHref,
  score,
  formula,
  gate,
  qualityRows,
  qualityBeforeSafety,
  safetyMultiplier,
  computedQuality,
  hotnessBeforeSafety,
  computedHotness,
  computedVisibility,
  waveRepTotal,
  formulaSource,
  scoreMismatchDetail,
  zone,
}: {
  readonly locale: SupportedLocale;
  readonly wave: ApiWave;
  readonly waveHref: string;
  readonly score: ApiWaveScore;
  readonly formula: ApiWaveScoreFormula;
  readonly gate: ApiWaveScoreQualityGate;
  readonly qualityRows: readonly CalculationRow[];
  readonly qualityBeforeSafety: number;
  readonly safetyMultiplier: number;
  readonly computedQuality: number;
  readonly hotnessBeforeSafety: number;
  readonly computedHotness: number;
  readonly computedVisibility: number;
  readonly waveRepTotal: number;
  readonly formulaSource: string;
  readonly scoreMismatchDetail: string;
  readonly zone?: DisplayTimeZone | undefined;
}): string {
  const number = (value: number) => formatScore(value, locale);
  const weight = (value: number) => formatWeight(value, locale);
  const bullet = (label: string, value: string) => `- ${label}: ${value}`;
  const withComputed = (reported: string, computed: number) =>
    t(locale, "waveDiscoveryScore.labels.withComputed", {
      reported,
      computed: number(computed),
    });
  const qualityLines = qualityRows.map((row) => {
    const contribution = row.score * row.weight;
    return bullet(
      row.label,
      `${number(row.score)} x ${weight(row.weight)} = ${number(contribution)}`
    );
  });
  const mismatchLines = scoreMismatchDetail
    ? [
        "",
        `${t(locale, "waveDiscoveryScore.labels.formulaDrift")}: ${scoreMismatchDetail}`,
      ]
    : [];
  const hotnessWeights = formula.hotness_component_weights;
  const visibilityWeights = formula.visibility_component_weights;
  const visibility = t(locale, "waves.discoveryScore.results.visibilityLabel");
  const quality = t(locale, "waves.score.summary.quality");
  const visibilityFormula =
    `${t(locale, "waveDiscoveryScore.labels.qualityFactor")} x ${weight(visibilityWeights.quality_score)} + ` +
    `${t(locale, "waveDiscoveryScore.labels.gatedFactor")} x ${weight(visibilityWeights.gated_hotness_score)} = ${number(score.visibility_score)}`;

  return [
    `# ${t(locale, "waveDiscoveryScore.labels.analysisHeading", { waveName: wave.name })}`,
    "",
    `${t(locale, "rep.categories.wave.table.wave")}: ${getCurrentOrigin()}${waveHref}`,
    `${t(locale, "waveDiscoveryScore.labels.creator")}: ${getWaveDisplayHandle(wave)}`,
    `${t(locale, "waveDiscoveryScore.labels.calculated")}: ${formatTimestamp(score.calculated_at, locale, zone)}`,
    `${t(locale, "waveDiscoveryScore.labels.version")}: ${score.score_version}`,
    `${t(locale, "waveDiscoveryScore.labels.formulaSource")}: ${formulaSource}`,
    "",
    `## ${t(locale, "waveDiscoveryScore.labels.scores")}`,
    bullet(
      visibility,
      `${number(score.visibility_score)} (${score.visibility_tier})`
    ),
    bullet(quality, number(score.quality_score)),
    bullet(
      t(locale, "waves.score.summary.hotness"),
      number(score.hotness_score)
    ),
    bullet(
      t(locale, "rep.categories.wave.metrics.rep"),
      t(locale, "waveDiscoveryScore.labels.repConversion", {
        total: formatInteger(waveRepTotal, locale),
        component: number(score.components.wave_rep_component_score),
      })
    ),
    ...mismatchLines,
    "",
    `## ${quality}`,
    ...qualityLines,
    bullet(
      t(locale, "waves.discoveryScore.results.baseQualityLabel"),
      number(qualityBeforeSafety)
    ),
    bullet(
      t(locale, "waveDiscoveryScore.safetyMultiplier"),
      number(safetyMultiplier)
    ),
    bullet(
      t(locale, "waveDiscoveryScore.labels.finalQuality"),
      withComputed(number(score.quality_score), computedQuality)
    ),
    "",
    `## ${t(locale, "waveDiscoveryScore.labels.hotnessAndVisibility")}`,
    bullet(
      t(locale, "waveDiscoveryScore.recentTrustedActivity"),
      `${number(score.components.recent_trusted_activity_score)} x ${weight(hotnessWeights.recent_trusted_activity_score)}`
    ),
    bullet(
      t(locale, "waveDiscoveryScore.labels.qualityInHotness"),
      `${number(score.quality_score)} x ${weight(hotnessWeights.quality_score)}`
    ),
    bullet(
      t(locale, "waveDiscoveryScore.labels.baseHotness"),
      number(hotnessBeforeSafety)
    ),
    bullet(
      t(locale, "waveDiscoveryScore.labels.finalHotness"),
      withComputed(number(score.hotness_score), computedHotness)
    ),
    bullet(
      t(locale, "waves.discoveryScore.results.qualityGateTitle"),
      `clamp(${number(score.quality_score)} / ${number(gate.threshold)}, 0, 1) = ${number(gate.multiplier)}`
    ),
    bullet(
      t(locale, "waveDiscoveryScore.gatedHotness"),
      number(gate.gated_hotness_score)
    ),
    bullet(visibility, withComputed(visibilityFormula, computedVisibility)),
    "",
    `## ${t(locale, "waveDiscoveryScore.labels.penalties")}`,
    bullet(
      t(locale, "waves.discoveryScore.penalties.singleActorLabel"),
      formatPenalty(score.penalties.single_actor_penalty, locale)
    ),
    bullet(
      t(locale, "waves.discoveryScore.penalties.lowTrustFloodLabel"),
      formatPenalty(score.penalties.low_trust_flood_penalty, locale)
    ),
    bullet(
      t(locale, "waves.discoveryScore.penalties.crossPostPressureLabel"),
      formatPenalty(score.penalties.cross_post_pressure, locale)
    ),
    bullet(
      t(locale, "waves.discoveryScore.penalties.crossPostPenaltyLabel"),
      formatPenalty(score.penalties.cross_post_penalty, locale)
    ),
    bullet(
      t(locale, "waves.discoveryScore.penalties.negativeRepLabel"),
      formatPenalty(score.penalties.negative_rep_penalty, locale)
    ),
    "",
    `${t(locale, "waveDiscoveryScore.labels.formulaPage")}: ${getCurrentOrigin()}/network/wave-score`,
  ].join("\n");
}
