import "@/i18n/namespaces/wave-discovery-score";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  withDisplayTimeZone,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveScore } from "@/generated/models/ApiWaveScore";
import type { ApiWaveScoreFormula } from "@/generated/models/ApiWaveScoreFormula";
import type { ApiWaveScoreQualityGate } from "@/generated/models/ApiWaveScoreQualityGate";
import {
  getMessageIdFromPathname,
  getWaveIdFromPathname,
  getWaveRoute,
} from "@/helpers/navigation.helpers";
import { parseSeizeWaveLink } from "@/helpers/SeizeLinkParser";
import {
  formatInteger as formatLocalizedInteger,
  formatNumber,
  formatPercent,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import "@/i18n/namespaces/profile-rep";
import { t, type MessageKey } from "@/i18n/messages";
import {
  ChartBarIcon,
  FireIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

import type { CalculationRow } from "./types";

interface FormulaStep {
  readonly label: string;
  readonly formula: string;
  readonly description: string;
  readonly icon: typeof ShieldCheckIcon;
  readonly toneClasses: string;
}

interface ScoreReconciliationMismatch {
  readonly label: string;
  readonly apiScore: number;
  readonly computedScore: number;
}

type ApiWaveScoreWithRuntimeOptionalMetadata = Omit<
  ApiWaveScore,
  "formula" | "quality_gate"
> & {
  readonly formula?: ApiWaveScoreFormula | null;
  readonly quality_gate?: ApiWaveScoreQualityGate | null;
};

const UUID_REGEX =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const SCORE_RECONCILIATION_EPSILON = 0.05;
export const DEFAULT_BACK_HREF = "/about";

const DEFAULT_FORMULA: ApiWaveScoreFormula = {
  max_level_raw_for_score: 25000000,
  max_wave_rep_for_score: 200000000,
  trusted_level_raw: 1000,
  low_trust_level_raw: 25,
  recent_activity_window_ms: 7 * 24 * 60 * 60 * 1000,
  recent_activity_half_life_ms: 2 * 24 * 60 * 60 * 1000,
  participation_saturation_scale: 600,
  trusted_diversity_saturation_scale: 8,
  trusted_subscription_saturation_scale: 30,
  recent_activity_saturation_scale: 250,
  trusted_visible_min_visibility_score: 55,
  exploration_neutral_min_visibility_score: 25,
  demoted_min_visibility_score: 10,
  quality_component_weights: {
    creator_score: 0.2,
    level_weighted_participation_score: 0.2,
    trusted_diversity_score: 0.15,
    trusted_subscription_score: 0.1,
    wave_rep_component_score: 0.35,
  },
  hotness_component_weights: {
    recent_trusted_activity_score: 0.65,
    quality_score: 0.35,
  },
  visibility_component_weights: {
    quality_score: 0.65,
    gated_hotness_score: 0.35,
  },
};

const DEFAULT_QUALITY_GATE_THRESHOLD = 25;

const DATE_TIME_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

export function getFormulaSteps(
  locale: SupportedLocale
): readonly FormulaStep[] {
  const creator = t(locale, "waveDiscoveryScore.labels.creatorFactor");
  const posters = t(locale, "waveDiscoveryScore.labels.posterLevelsFactor");
  const diversity = t(locale, "waveDiscoveryScore.labels.diversityFactor");
  const subscriptions = t(
    locale,
    "waveDiscoveryScore.labels.subscriptionsFactor"
  );
  const recent = t(locale, "waveDiscoveryScore.labels.recentFactor");
  const quality = t(locale, "waveDiscoveryScore.labels.qualityFactor");
  const gated = t(locale, "waveDiscoveryScore.labels.gatedFactor");
  return [
    {
      label: t(locale, "waves.score.summary.quality"),
      formula: `(${creator} x 20%) + (${posters} x 20%) + (${diversity} x 15%) + (${subscriptions} x 10%) + (REP x 35%)`,
      description: t(locale, "waveDiscoveryScore.labels.qualityExplanation"),
      icon: ShieldCheckIcon,
      toneClasses: "tw-bg-sky-500/10 tw-text-sky-200 tw-ring-sky-400/25",
    },
    {
      label: t(locale, "waves.score.summary.hotness"),
      formula: `(${recent} x 65%) + (${quality} x 35%)`,
      description: t(locale, "waveDiscoveryScore.labels.hotnessExplanation"),
      icon: FireIcon,
      toneClasses: "tw-bg-amber-500/10 tw-text-amber-200 tw-ring-amber-400/25",
    },
    {
      label: t(locale, "waveDiscoveryScore.labels.qualityGateHeading"),
      formula: `clamp(${quality} / 25, 0, 1)`,
      description: t(locale, "waveDiscoveryScore.labels.gateExplanation"),
      icon: ChartBarIcon,
      toneClasses:
        "tw-bg-emerald-500/10 tw-text-emerald-200 tw-ring-emerald-400/25",
    },
    {
      label: t(locale, "waves.discoveryScore.results.visibilityLabel"),
      formula: `(${quality} x 65%) + (${gated} x 35%)`,
      description: t(locale, "waveDiscoveryScore.labels.visibilityExplanation"),
      icon: SparklesIcon,
      toneClasses:
        "tw-bg-violet-500/10 tw-text-violet-200 tw-ring-violet-400/25",
    },
  ];
}

export function toNumber(value: unknown, fallback = 0): number {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roundScore(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatScore(value: unknown, locale: SupportedLocale): string {
  return formatNumber(locale, roundScore(toNumber(value)), {
    maximumFractionDigits: 2,
  });
}

export function getScoreReconciliationMismatches(
  scores: readonly ScoreReconciliationMismatch[]
): ScoreReconciliationMismatch[] {
  return scores.filter(
    ({ apiScore, computedScore }) =>
      Math.abs(apiScore - computedScore) > SCORE_RECONCILIATION_EPSILON
  );
}

export function formatScoreMismatch(
  { label, apiScore, computedScore }: ScoreReconciliationMismatch,
  locale: SupportedLocale
): string {
  return t(locale, "waveDiscoveryScore.labels.mismatch", {
    label,
    api: formatScore(apiScore, locale),
    computed: formatScore(computedScore, locale),
  });
}

export function formatCompact(value: unknown, locale: SupportedLocale): string {
  const numericValue = toNumber(value);
  return formatNumber(locale, numericValue, {
    notation: "compact",
    maximumFractionDigits: 1,
    signDisplay: numericValue > 0 ? "always" : "auto",
  });
}

export function formatInteger(value: unknown, locale: SupportedLocale): string {
  return formatLocalizedInteger(locale, toNumber(value));
}

export function formatWeight(value: number, locale: SupportedLocale): string {
  return formatPercent(locale, value, 0);
}

export function formatPenalty(value: number, locale: SupportedLocale): string {
  return formatPercent(locale, roundScore(toNumber(value)) / 100, 2);
}

export function formatTimestamp(
  timestamp: unknown,
  locale: SupportedLocale,
  zone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE
): string {
  const numericTimestamp = toNumber(timestamp);
  if (numericTimestamp <= 0) {
    return t(locale, "waveDiscoveryScore.labels.uncalculated");
  }
  return new Intl.DateTimeFormat(
    locale,
    withDisplayTimeZone(zone, DATE_TIME_FORMAT)
  ).format(new Date(numericTimestamp));
}

export function formatDaysFromMs(
  value: unknown,
  locale: SupportedLocale
): string {
  const days = toNumber(value) / (24 * 60 * 60 * 1000);
  return formatNumber(locale, roundScore(days), {
    style: "unit",
    unit: "day",
    unitDisplay: "long",
    maximumFractionDigits: 2,
  });
}

function getOptionalFormula(score: ApiWaveScore): ApiWaveScoreFormula | null {
  return (score as ApiWaveScoreWithRuntimeOptionalMetadata).formula ?? null;
}

function getOptionalQualityGate(
  score: ApiWaveScore
): ApiWaveScoreQualityGate | null {
  return (
    (score as ApiWaveScoreWithRuntimeOptionalMetadata).quality_gate ?? null
  );
}

export function hasFormulaMetadata(score: ApiWaveScore): boolean {
  return (
    getOptionalFormula(score) !== null && getOptionalQualityGate(score) !== null
  );
}

export function getFormula(score: ApiWaveScore): ApiWaveScoreFormula {
  return getOptionalFormula(score) ?? DEFAULT_FORMULA;
}

export function getQualityGate(score: ApiWaveScore): ApiWaveScoreQualityGate {
  const qualityScore = toNumber(score.quality_score);
  const qualityGate = getOptionalQualityGate(score);
  const threshold = qualityGate?.threshold ?? DEFAULT_QUALITY_GATE_THRESHOLD;
  const multiplier =
    qualityGate?.multiplier ?? clamp(qualityScore / threshold, 0, 1);
  return {
    threshold,
    multiplier,
    gated_hotness_score:
      qualityGate?.gated_hotness_score ??
      roundScore(toNumber(score.hotness_score) * multiplier),
  };
}

export function getCurrentOrigin(): string {
  const browserWindow = (
    globalThis as unknown as {
      readonly window?: Window;
    }
  ).window;
  if (browserWindow !== undefined) {
    return browserWindow.location.origin;
  }
  return "https://6529.io";
}

export function sanitizeReturnTo(
  value: string | null | undefined
): string | null {
  const trimmed = value?.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }

  try {
    const url = new URL(trimmed, getCurrentOrigin());
    if (url.origin !== getCurrentOrigin()) {
      return null;
    }
    const safePath = `${url.pathname}${url.search}${url.hash}`;
    if (url.pathname === "/network/wave-score") {
      return null;
    }
    return safePath;
  } catch {
    return null;
  }
}

export function getBackLinkLabel(
  href: string,
  locale: SupportedLocale
): string {
  if (href.startsWith("/waves/") || href.startsWith("/messages/")) {
    return t(locale, "waveScore.navigation.back.wave");
  }
  if (href !== DEFAULT_BACK_HREF) {
    return t(locale, "waveScore.navigation.back.previous");
  }
  return t(locale, "waveScore.navigation.back.about");
}

export function scrollElementIntoNearestView(
  element: HTMLElement | null
): void {
  if (!element) {
    return;
  }

  const prefersReducedMotion =
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

  element.scrollIntoView({
    behavior: prefersReducedMotion ? "auto" : "smooth",
    block: "nearest",
  });
}

function sanitizeWaveId(value: string | null): string | null {
  let trimmed = value?.trim();
  if (!trimmed) {
    return null;
  }
  while (trimmed.endsWith("/")) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed || null;
}

export function parseWaveIdFromInput(input: string): string | null {
  const trimmedInput = input.trim();
  if (!trimmedInput) {
    return null;
  }

  const strictWaveId = parseSeizeWaveLink(trimmedInput);
  if (strictWaveId) {
    return strictWaveId;
  }

  if (UUID_REGEX.test(trimmedInput)) {
    return trimmedInput;
  }

  try {
    const url = new URL(trimmedInput, getCurrentOrigin());
    const waveIdFromPath =
      getWaveIdFromPathname(url.pathname) ??
      getMessageIdFromPathname(url.pathname);
    if (waveIdFromPath) {
      return sanitizeWaveId(waveIdFromPath);
    }

    if (url.pathname === "/waves") {
      return sanitizeWaveId(url.searchParams.get("wave"));
    }
  } catch {
    return null;
  }

  return null;
}

export function getWaveDisplayHandle(wave: ApiWave): string {
  return wave.author.handle ?? wave.author.primary_address;
}

export function getWaveHref(wave: ApiWave): string {
  const isDirectMessage =
    wave.wave.type === ApiWaveType.Chat &&
    Boolean(wave.chat.scope.group?.is_direct_message);
  return getWaveRoute({
    waveId: wave.id,
    isDirectMessage,
    isApp: false,
  });
}

export type CalculatorError =
  | { readonly message: string }
  | { readonly key: MessageKey };

export function getCalculatorError(error: unknown): CalculatorError {
  if (typeof error === "string") {
    return { message: error };
  }
  if (error instanceof Error) {
    return { message: error.message };
  }
  return { key: "waveDiscoveryScore.labels.loadError" };
}

export function buildQualityRows(
  score: ApiWaveScore,
  locale: SupportedLocale
): CalculationRow[] {
  const formula = getFormula(score);
  const weights = formula.quality_component_weights;
  const components = score.components;

  return [
    {
      label: t(locale, "waveDiscoveryScore.labels.creatorScore"),
      description: t(locale, "waveDiscoveryScore.labels.creatorDescription"),
      score: toNumber(components.creator_score),
      weight: toNumber(weights.creator_score),
      tone: "tw-bg-sky-500",
    },
    {
      label: t(locale, "waveDiscoveryScore.labels.posterLevel"),
      description: t(locale, "waveDiscoveryScore.labels.posterDescription"),
      score: toNumber(components.level_weighted_participation_score),
      weight: toNumber(weights.level_weighted_participation_score),
      tone: "tw-bg-cyan-400",
    },
    {
      label: t(locale, "waveDiscoveryScore.labels.diversity"),
      description: t(locale, "waveDiscoveryScore.labels.diversityDescription"),
      score: toNumber(components.trusted_diversity_score),
      weight: toNumber(weights.trusted_diversity_score),
      tone: "tw-bg-emerald-400",
    },
    {
      label: t(locale, "waveDiscoveryScore.labels.subscriptions"),
      description: t(
        locale,
        "waveDiscoveryScore.labels.subscriptionsDescription"
      ),
      score: toNumber(components.trusted_subscription_score),
      weight: toNumber(weights.trusted_subscription_score),
      tone: "tw-bg-teal-400",
    },
    {
      label: t(locale, "rep.categories.wave.metrics.rep"),
      description: t(locale, "waveDiscoveryScore.labels.repDescription"),
      score: toNumber(components.wave_rep_component_score),
      weight: toNumber(weights.wave_rep_component_score),
      tone: "tw-bg-fuchsia-400",
    },
  ];
}

export function calculateWeightedTotal(
  rows: readonly CalculationRow[]
): number {
  return rows.reduce((total, row) => total + row.score * row.weight, 0);
}

export function getRepComponentFormula(
  totalRep: number,
  maxWaveRep: number,
  locale: SupportedLocale
): string {
  if (totalRep === 0) {
    return "50";
  }

  const total = formatInteger(totalRep, locale);
  const cap = formatInteger(maxWaveRep, locale);
  return `50 + sign(${total}) x 50 x log10(1 + min(abs(${total}), ${cap})) / log10(1 + ${cap})`;
}
