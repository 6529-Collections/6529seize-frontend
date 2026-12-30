"use client";

import "@/i18n/namespaces/wave-discovery-score";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t, tRich } from "@/i18n/messages";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { useEffect, useId, useRef, useState } from "react";

import { WaveTrustSignals } from "@/components/waves/WaveTrustSignals";
import Button from "@/components/utils/button/Button";
import ButtonLink from "@/components/utils/button/ButtonLink";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  ArrowLongRightIcon,
  CameraIcon,
  ChartBarIcon,
  ClipboardDocumentIcon,
  FireIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";

import {
  buildWaveScoreMarkdown,
  getClipboardNavigator,
  getShareStatusMessage,
  getWaveScoreScreenshotName,
  SHARE_STATUS,
  type ShareStatus,
} from "./shareUtils";
import {
  ConstantStat,
  FormulaResultPanel,
  MiniEquation,
  PenaltyStat,
  ScoreStat,
  WeightedRow,
} from "./WaveScoreResultStats";
import {
  buildQualityRows,
  calculateWeightedTotal,
  formatCompact,
  formatDaysFromMs,
  formatInteger,
  formatScore,
  formatScoreMismatch,
  formatTimestamp,
  formatWeight,
  getFormula,
  getQualityGate,
  getRepComponentFormula,
  getScoreReconciliationMismatches,
  getWaveDisplayHandle,
  getWaveHref,
  hasFormulaMetadata,
  roundScore,
  toNumber,
} from "./scoreUtils";

export function WaveScoreResult({ wave }: { readonly wave: ApiWave }) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const resultTitleId = useId();
  const score = wave.wave_score;
  const waveHref = getWaveHref(wave);
  const analysisRef = useRef<HTMLElement>(null);
  const shareStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [shareStatus, setShareStatus] = useState<ShareStatus>(
    SHARE_STATUS.IDLE
  );

  useEffect(() => {
    return () => {
      if (shareStatusTimerRef.current) {
        clearTimeout(shareStatusTimerRef.current);
      }
    };
  }, []);

  const setTemporaryShareStatus = (nextStatus: ShareStatus) => {
    setShareStatus(nextStatus);
    if (shareStatusTimerRef.current) {
      clearTimeout(shareStatusTimerRef.current);
    }
    if (nextStatus !== SHARE_STATUS.SCREENSHOT_LOADING) {
      shareStatusTimerRef.current = setTimeout(() => {
        setShareStatus(SHARE_STATUS.IDLE);
      }, 3000);
    }
  };

  if (!score) {
    return (
      <section
        aria-labelledby={resultTitleId}
        className="tw-rounded-lg tw-bg-iron-950/70 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10"
      >
        <h2
          id={resultTitleId}
          className="tw-break-words tw-text-lg tw-font-semibold tw-text-white"
        >
          {wave.name}
        </h2>
        <p className="tw-mt-2 tw-text-sm tw-text-iron-400">
          {t(locale, "waves.discoveryScore.results.noScoreMessage")}
        </p>
      </section>
    );
  }

  const formula = getFormula(score);
  const gate = getQualityGate(score);
  const qualityRows = buildQualityRows(score, locale);
  const qualityBeforeSafety = roundScore(calculateWeightedTotal(qualityRows));
  const safetyMultiplier = toNumber(score.penalties.safety_multiplier, 1);
  const computedQuality = roundScore(qualityBeforeSafety * safetyMultiplier);
  const hotnessBeforeSafety = roundScore(
    toNumber(score.components.recent_trusted_activity_score) *
      toNumber(
        formula.hotness_component_weights.recent_trusted_activity_score
      ) +
      toNumber(score.quality_score) *
        toNumber(formula.hotness_component_weights.quality_score)
  );
  const computedHotness = roundScore(hotnessBeforeSafety * safetyMultiplier);
  const computedVisibility = roundScore(
    toNumber(score.quality_score) *
      toNumber(formula.visibility_component_weights.quality_score) +
      toNumber(gate.gated_hotness_score) *
        toNumber(formula.visibility_component_weights.gated_hotness_score)
  );
  const waveRepTotal = wave.wave_rep?.total_rep ?? 0;
  const hasScoreFormulaMetadata = hasFormulaMetadata(score);
  const formulaSource = hasScoreFormulaMetadata
    ? t(locale, "waveDiscoveryScore.labels.apiMetadata")
    : t(locale, "waveDiscoveryScore.labels.fallback");
  const fallbackReconciliationDetail = t(
    locale,
    "waveDiscoveryScore.labels.unreconciled"
  );
  const scoreMismatches = hasScoreFormulaMetadata
    ? getScoreReconciliationMismatches([
        {
          label: t(locale, "waves.score.summary.quality"),
          apiScore: score.quality_score,
          computedScore: computedQuality,
        },
        {
          label: t(locale, "waves.score.summary.hotness"),
          apiScore: score.hotness_score,
          computedScore: computedHotness,
        },
        {
          label: t(locale, "waves.discoveryScore.results.visibilityLabel"),
          apiScore: score.visibility_score,
          computedScore: computedVisibility,
        },
      ])
    : [];
  const scoreMismatchDetail = scoreMismatches
    .map((mismatch) => formatScoreMismatch(mismatch, locale))
    .join("; ");
  const markdownAnalysis = buildWaveScoreMarkdown({
    locale,
    zone,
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
  });

  const handleCopyMarkdown = async () => {
    try {
      const clipboard = getClipboardNavigator()?.clipboard;
      if (typeof clipboard?.writeText !== "function") {
        throw new TypeError("Clipboard API unavailable");
      }
      await clipboard.writeText(markdownAnalysis);
      setTemporaryShareStatus(SHARE_STATUS.COPIED);
    } catch (copyError) {
      console.error("Wave score markdown copy failed", copyError);
      setTemporaryShareStatus(SHARE_STATUS.COPY_ERROR);
    }
  };

  const handleDownloadScreenshot = async () => {
    const analysisNode = analysisRef.current;
    if (!analysisNode) {
      setTemporaryShareStatus(SHARE_STATUS.SCREENSHOT_ERROR);
      return;
    }

    setShareStatus(SHARE_STATUS.SCREENSHOT_LOADING);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(analysisNode, {
        backgroundColor: "#050505",
        cacheBust: true,
        pixelRatio: 2,
        filter: (node) =>
          !(
            node instanceof HTMLElement &&
            node.dataset["waveScoreScreenshotExclude"] === "true"
          ),
      });
      const link = globalThis.document.createElement("a");
      link.href = dataUrl;
      link.download = getWaveScoreScreenshotName(wave.name);
      globalThis.document.body.appendChild(link);
      try {
        link.click();
      } finally {
        link.remove();
      }
      setTemporaryShareStatus(SHARE_STATUS.SCREENSHOT_READY);
    } catch (screenshotError) {
      console.error("Wave score screenshot failed", screenshotError);
      setTemporaryShareStatus(SHARE_STATUS.SCREENSHOT_ERROR);
    }
  };

  return (
    <section
      ref={analysisRef}
      className="tw-space-y-5"
      aria-labelledby={resultTitleId}
    >
      <div className="tw-rounded-lg tw-bg-iron-950/70 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10">
        <div className="tw-flex tw-flex-col tw-gap-4 lg:tw-flex-row lg:tw-items-start lg:tw-justify-between">
          <div className="tw-min-w-0">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
              <h2
                id={resultTitleId}
                className="tw-min-w-0 tw-break-words tw-text-xl tw-font-semibold tw-text-white"
              >
                {wave.name}
              </h2>
              <span className="tw-rounded-md tw-bg-black/35 tw-px-2 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-white/10">
                {score.score_version}
              </span>
            </div>
            <p className="tw-mt-2 tw-text-sm tw-text-iron-400">
              {t(locale, "waveDiscoveryScore.labels.creatorAndTime", {
                author: getWaveDisplayHandle(wave),
                timestamp: formatTimestamp(score.calculated_at, locale, zone),
              })}
            </p>
            {scoreMismatches.length > 0 && (
              <div
                role="note"
                className="tw-mt-4 tw-rounded-lg tw-bg-amber-500/10 tw-p-3 tw-text-sm tw-text-amber-100 tw-ring-1 tw-ring-inset tw-ring-amber-400/25"
              >
                <p className="tw-font-semibold">
                  {t(locale, "waves.discoveryScore.results.formulaDriftLabel")}
                </p>
                <p className="tw-mt-1 tw-text-amber-100/85">
                  {scoreMismatchDetail}
                </p>
              </div>
            )}
            <WaveTrustSignals
              waveRep={wave.wave_rep ?? null}
              waveScore={score}
              className="tw-mt-4"
            />
          </div>
          <div
            data-wave-score-screenshot-exclude="true"
            className="tw-flex tw-flex-col tw-items-stretch tw-gap-2 sm:tw-flex-row sm:tw-flex-wrap lg:tw-items-start"
          >
            <Button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              variant="secondary"
              size="md"
              aria-label={t(
                locale,
                "waves.discoveryScore.results.copyMarkdownAccessibleLabel"
              )}
            >
              <ClipboardDocumentIcon className="tw-size-4" aria-hidden="true" />
              {t(locale, "common.copy")}
            </Button>
            <Button
              type="button"
              onClick={() => void handleDownloadScreenshot()}
              loading={shareStatus === SHARE_STATUS.SCREENSHOT_LOADING}
              variant="secondary"
              size="md"
              aria-label={t(
                locale,
                "waves.discoveryScore.results.downloadScreenshotAccessibleLabel"
              )}
            >
              <CameraIcon className="tw-size-4" aria-hidden="true" />
              {t(locale, "waves.discoveryScore.results.screenshotButton")}
            </Button>
            <ButtonLink href={waveHref} variant="tertiary" size="md">
              {t(locale, "waves.discoveryScore.results.openWaveLink")}
              <ArrowLongRightIcon className="tw-size-4" aria-hidden="true" />
            </ButtonLink>
          </div>
        </div>
        <output
          data-wave-score-screenshot-exclude="true"
          aria-atomic="true"
          className="tw-mt-3 tw-min-h-5 tw-text-xs tw-font-medium tw-text-iron-300"
        >
          {getShareStatusMessage(shareStatus, locale)}
        </output>

        <div className="tw-mt-5 tw-grid tw-gap-3 sm:tw-grid-cols-2 xl:tw-grid-cols-4">
          <ScoreStat
            label={t(locale, "waves.discoveryScore.results.visibilityLabel")}
            value={score.visibility_score}
            icon={SparklesIcon}
            toneClass="tw-bg-violet-400"
          />
          <ScoreStat
            label={t(locale, "waves.score.summary.quality")}
            value={score.quality_score}
            icon={ShieldCheckIcon}
            toneClass="tw-bg-sky-400"
          />
          <ScoreStat
            label={t(locale, "waves.score.summary.hotness")}
            value={score.hotness_score}
            icon={FireIcon}
            toneClass="tw-bg-amber-400"
          />
          <ScoreStat
            label={t(locale, "waves.discoveryScore.results.repComponentLabel")}
            value={score.components.wave_rep_component_score}
            icon={ScaleIcon}
            toneClass="tw-bg-fuchsia-400"
          />
        </div>
      </div>

      <div className="tw-grid tw-gap-5 xl:tw-grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <div className="tw-min-w-0 tw-break-words tw-rounded-lg tw-bg-iron-950/60 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
            <h3 className="tw-text-base tw-font-semibold tw-text-white">
              {t(
                locale,
                "waves.discoveryScore.results.qualityCalculationHeading"
              )}
            </h3>
            <span className="tw-rounded-md tw-bg-black/35 tw-px-2 tw-py-1 tw-text-xs tw-text-iron-400">
              {formulaSource}
            </span>
          </div>
          <div className="tw-mt-4 tw-space-y-3">
            {qualityRows.map((row) => (
              <WeightedRow key={row.label} row={row} />
            ))}
          </div>
          <div className="tw-mt-5 tw-grid tw-gap-3 sm:tw-grid-cols-3">
            <MiniEquation
              label={t(locale, "waves.discoveryScore.results.baseQualityLabel")}
              value={qualityBeforeSafety}
              detail={t(locale, "waveDiscoveryScore.labels.weightedSum")}
            />
            <MiniEquation
              label={t(
                locale,
                "waves.discoveryScore.results.safetyMultiplierLabel"
              )}
              value={safetyMultiplier}
              detail={t(locale, "waveDiscoveryScore.labels.penaltyFloor", {
                floor: formatScore(0.25, locale),
              })}
            />
            <MiniEquation
              label={t(locale, "waves.score.summary.quality")}
              value={score.quality_score}
              detail={
                hasScoreFormulaMetadata
                  ? t(locale, "waveDiscoveryScore.labels.computed", {
                      value: formatScore(computedQuality, locale),
                    })
                  : fallbackReconciliationDetail
              }
            />
          </div>
        </div>

        <div className="tw-min-w-0 tw-break-words tw-rounded-lg tw-bg-iron-950/60 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10">
          <h3 className="tw-text-base tw-font-semibold tw-text-white">
            {t(locale, "waves.discoveryScore.results.repScaleHeading")}
          </h3>
          <p className="tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-400">
            {tRich(locale, "waveDiscoveryScore.labels.repScale", {
              amount: (
                <span key="amount" className="tw-font-semibold tw-text-white">
                  {formatCompact(waveRepTotal, locale)}
                </span>
              ),
              weight: formatWeight(
                formula.quality_component_weights.wave_rep_component_score,
                locale
              ),
            })}
          </p>
          <div className="tw-mt-4 tw-rounded-lg tw-bg-black/25 tw-p-3 tw-ring-1 tw-ring-inset tw-ring-white/10">
            <p className="tw-break-words tw-font-mono tw-text-xs tw-leading-5 tw-text-iron-200">
              {getRepComponentFormula(
                waveRepTotal,
                formula.max_wave_rep_for_score,
                locale
              )}
            </p>
          </div>
          <div className="tw-mt-4 tw-grid sm:tw-grid-cols-3 tw-gap-2">
            <MiniEquation
              label={t(locale, "waves.discoveryScore.results.positiveRepLabel")}
              value={wave.wave_rep?.positive_rep ?? 0}
              detail={t(locale, "waveDiscoveryScore.labels.rawRep")}
            />
            <MiniEquation
              label={t(locale, "waves.discoveryScore.results.negativeRepLabel")}
              value={wave.wave_rep?.negative_rep ?? 0}
              detail={t(locale, "waveDiscoveryScore.labels.rawRep")}
            />
            <MiniEquation
              label={t(locale, "waves.discoveryScore.results.ratersLabel")}
              value={wave.wave_rep?.contributor_count ?? 0}
              detail={t(locale, "waveDiscoveryScore.labels.profiles")}
            />
          </div>
        </div>
      </div>

      <div className="tw-grid tw-gap-5 lg:tw-grid-cols-3">
        <FormulaResultPanel
          title={t(locale, "waves.score.summary.hotness")}
          icon={FireIcon}
          toneClasses="tw-bg-amber-500/10 tw-text-amber-200 tw-ring-amber-400/25"
          rows={[
            {
              label: t(locale, "waveDiscoveryScore.recentTrustedActivity"),
              value: score.components.recent_trusted_activity_score,
              detail: formatWeight(
                formula.hotness_component_weights.recent_trusted_activity_score,
                locale
              ),
            },
            {
              label: t(locale, "waveDiscoveryScore.qualityColumn"),
              value: score.quality_score,
              detail: formatWeight(
                formula.hotness_component_weights.quality_score,
                locale
              ),
            },
            {
              label: t(locale, "waveDiscoveryScore.safetyMultiplier"),
              value: safetyMultiplier,
              detail: t(locale, "waveDiscoveryScore.labels.appliedAgain"),
            },
          ]}
          footer={
            hasScoreFormulaMetadata
              ? t(locale, "waveDiscoveryScore.labels.hotnessCalculation", {
                  base: formatScore(hotnessBeforeSafety, locale),
                  hotness: formatScore(score.hotness_score, locale),
                  computed: formatScore(computedHotness, locale),
                })
              : t(locale, "waveDiscoveryScore.labels.hotnessFallback")
          }
        />

        <FormulaResultPanel
          title={t(locale, "waves.discoveryScore.results.qualityGateTitle")}
          icon={ChartBarIcon}
          toneClasses="tw-bg-emerald-500/10 tw-text-emerald-200 tw-ring-emerald-400/25"
          rows={[
            {
              label: t(locale, "waveDiscoveryScore.thresholdColumn"),
              value: gate.threshold,
              detail: t(locale, "waveDiscoveryScore.labels.qualityNeeded"),
            },
            {
              label: t(locale, "waveDiscoveryScore.multiplierColumn"),
              value: gate.multiplier,
              detail: `clamp(${formatScore(score.quality_score, locale)} / ${formatScore(gate.threshold, locale)})`,
            },
            {
              label: t(locale, "waveDiscoveryScore.gatedHotness"),
              value: gate.gated_hotness_score,
              detail: t(locale, "waveDiscoveryScore.labels.hotnessCredit"),
            },
          ]}
          footer={t(locale, "waveDiscoveryScore.labels.gateFooter")}
        />

        <FormulaResultPanel
          title={t(locale, "waves.discoveryScore.results.visibilityLabel")}
          icon={SparklesIcon}
          toneClasses="tw-bg-violet-500/10 tw-text-violet-200 tw-ring-violet-400/25"
          rows={[
            {
              label: t(locale, "waveDiscoveryScore.qualityColumn"),
              value: score.quality_score,
              detail: formatWeight(
                formula.visibility_component_weights.quality_score,
                locale
              ),
            },
            {
              label: t(locale, "waveDiscoveryScore.gatedHotness"),
              value: gate.gated_hotness_score,
              detail: formatWeight(
                formula.visibility_component_weights.gated_hotness_score,
                locale
              ),
            },
            {
              label: t(locale, "waveDiscoveryScore.tierColumn"),
              value: score.visibility_score,
              detail: score.visibility_tier,
            },
          ]}
          footer={
            hasScoreFormulaMetadata
              ? t(locale, "waveDiscoveryScore.labels.visibilityCalculation", {
                  visibility: formatScore(score.visibility_score, locale),
                  computed: formatScore(computedVisibility, locale),
                })
              : t(locale, "waveDiscoveryScore.labels.visibilityFallback")
          }
        />
      </div>

      <div className="tw-rounded-lg tw-bg-iron-950/60 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10">
        <h3 className="tw-text-base tw-font-semibold tw-text-white">
          {t(locale, "waves.discoveryScore.penalties.heading")}
        </h3>
        <p className="tw-mt-2 tw-text-sm tw-text-iron-400">
          {t(locale, "waves.discoveryScore.penalties.explanation")}
        </p>
        <div className="tw-mt-4 tw-grid tw-gap-3 sm:tw-grid-cols-2 lg:tw-grid-cols-5">
          <PenaltyStat
            label={t(locale, "waves.discoveryScore.penalties.singleActorLabel")}
            value={score.penalties.single_actor_penalty}
          />
          <PenaltyStat
            label={t(
              locale,
              "waves.discoveryScore.penalties.lowTrustFloodLabel"
            )}
            value={score.penalties.low_trust_flood_penalty}
          />
          <PenaltyStat
            label={t(
              locale,
              "waves.discoveryScore.penalties.crossPostPressureLabel"
            )}
            value={score.penalties.cross_post_pressure}
          />
          <PenaltyStat
            label={t(
              locale,
              "waves.discoveryScore.penalties.crossPostPenaltyLabel"
            )}
            value={score.penalties.cross_post_penalty}
          />
          <PenaltyStat
            label={t(locale, "waves.discoveryScore.penalties.negativeRepLabel")}
            value={score.penalties.negative_rep_penalty}
          />
        </div>
      </div>

      <div className="tw-rounded-lg tw-bg-iron-950/60 tw-p-5 tw-ring-1 tw-ring-inset tw-ring-white/10">
        <h3 className="tw-text-base tw-font-semibold tw-text-white">
          {t(locale, "waves.discoveryScore.constants.heading")}
        </h3>
        <p className="tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "waves.discoveryScore.constants.explanation")}
        </p>
        <div className="tw-mt-4 tw-grid tw-gap-3 sm:tw-grid-cols-2 lg:tw-grid-cols-4">
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.recentWindowLabel"
            )}
            value={formatDaysFromMs(formula.recent_activity_window_ms, locale)}
            detail={t(locale, "waveDiscoveryScore.labels.windowDetail")}
          />
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.recentHalfLifeLabel"
            )}
            value={formatDaysFromMs(
              formula.recent_activity_half_life_ms,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.halfLifeDetail")}
          />
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.postSaturationLabel"
            )}
            value={formatInteger(
              formula.participation_saturation_scale,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.postDetail")}
          />
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.activitySaturationLabel"
            )}
            value={formatInteger(
              formula.recent_activity_saturation_scale,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.recentFactor")}
          />
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.diversitySaturationLabel"
            )}
            value={formatInteger(
              formula.trusted_diversity_saturation_scale,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.diversityDetail")}
          />
          <ConstantStat
            label={t(
              locale,
              "waves.discoveryScore.constants.subscriptionSaturationLabel"
            )}
            value={formatInteger(
              formula.trusted_subscription_saturation_scale,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.subscriptionDetail")}
          />
          <ConstantStat
            label={t(locale, "waves.discoveryScore.constants.trustedTierLabel")}
            value={formatScore(
              formula.trusted_visible_min_visibility_score,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.trustedDetail")}
          />
          <ConstantStat
            label={t(locale, "waves.discoveryScore.constants.neutralTierLabel")}
            value={formatScore(
              formula.exploration_neutral_min_visibility_score,
              locale
            )}
            detail={t(locale, "waveDiscoveryScore.labels.neutralDetail")}
          />
        </div>
      </div>
    </section>
  );
}
