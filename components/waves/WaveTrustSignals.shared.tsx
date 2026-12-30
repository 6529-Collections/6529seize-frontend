import type { ApiWaveRepSummary } from "@/generated/models/ApiWaveRepSummary";
import type { ApiWaveScore } from "@/generated/models/ApiWaveScore";
import HoverCard from "@/components/utils/tooltip/HoverCard";

import { formatInteger, formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

export type WaveTrustSignalsVariant =
  | "card"
  | "sidebar"
  | "sidebar-inline"
  | "header-inline"
  | "header-avatar";
export type WaveTrustSignalsMode = "details" | "summary";
interface WaveScoreSummaryHeader {
  readonly title: string;
  readonly meta?: ReactNode | undefined;
}

export interface WaveTrustSignalsProps {
  readonly waveRep?: ApiWaveRepSummary | null | undefined;
  readonly waveScore?: ApiWaveScore | null | undefined;
  readonly variant?: WaveTrustSignalsVariant | undefined;
  readonly mode?: WaveTrustSignalsMode | undefined;
  readonly className?: string | undefined;
  readonly tooltipId?: string | undefined;
  readonly learnMoreHref?: string | undefined;
  readonly scoreDetailsDisabled?: boolean | undefined;
}

const compactNumber = (locale: MessageLocale, value: number): string =>
  formatNumber(locale, value, {
    notation: "compact",
    maximumFractionDigits: 1,
  });

const formatScore = (
  locale: MessageLocale,
  value: number | null | undefined
): string | null => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  return formatInteger(locale, Math.round(value));
};

const formatRep = (
  locale: MessageLocale,
  value: number | null | undefined
): string | null => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  if (value > 0) {
    return `+${compactNumber(locale, value)}`;
  }

  return compactNumber(locale, value);
};

const formatSignedFullNumber = (
  locale: MessageLocale,
  value: number | null | undefined
): string | null => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  const formatted = formatInteger(locale, Math.abs(value));
  if (value > 0) {
    return `+${formatted}`;
  }
  if (value < 0) {
    return `-${formatted}`;
  }
  return formatted;
};

const formatRepAccessibleValue = (
  locale: MessageLocale,
  value: number | null | undefined
): string | null => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  const formatted = formatInteger(locale, Math.abs(value));
  if (value > 0) {
    return t(locale, "waves.score.details.repPositive", {
      value: formatted,
    });
  }
  if (value < 0) {
    return t(locale, "waves.score.details.repNegative", {
      value: formatted,
    });
  }
  return t(locale, "waves.score.details.repNeutral", {
    value: formatted,
  });
};

const isInlineSidebarVariant = (variant: WaveTrustSignalsVariant): boolean =>
  variant === "sidebar-inline";

const isInlineHeaderVariant = (variant: WaveTrustSignalsVariant): boolean =>
  variant === "header-inline" || variant === "header-avatar";

const isInlineVariant = (variant: WaveTrustSignalsVariant): boolean =>
  isInlineSidebarVariant(variant) || isInlineHeaderVariant(variant);

const isSidebarVariant = (variant: WaveTrustSignalsVariant): boolean =>
  variant === "sidebar" || isInlineSidebarVariant(variant);

const INLINE_STAT_TONE_CLASSES =
  "tw-text-iron-400 desktop-hover:hover:tw-text-iron-300";

type VisibilityTone = "excellent" | "healthy" | "low" | "default";
type VisibilityToneContext = "inline-sidebar" | "inline-header" | "default";

const VISIBILITY_TONE_CLASSES: Record<
  VisibilityToneContext,
  Record<VisibilityTone, string>
> = {
  "inline-sidebar": {
    excellent: INLINE_STAT_TONE_CLASSES,
    healthy: INLINE_STAT_TONE_CLASSES,
    low: INLINE_STAT_TONE_CLASSES,
    default: INLINE_STAT_TONE_CLASSES,
  },
  "inline-header": {
    excellent: "tw-text-emerald-400 desktop-hover:hover:tw-text-emerald-300",
    healthy: "tw-text-amber-400 desktop-hover:hover:tw-text-amber-300",
    low: "tw-text-rose-400 desktop-hover:hover:tw-text-rose-300",
    default: "tw-text-primary-300 desktop-hover:hover:tw-text-primary-200",
  },
  default: {
    excellent:
      "tw-bg-emerald-500/10 tw-text-emerald-200 tw-ring-emerald-400/25",
    healthy: "tw-bg-amber-500/10 tw-text-amber-200 tw-ring-amber-400/25",
    low: "tw-bg-rose-500/10 tw-text-rose-200 tw-ring-rose-400/25",
    default: "tw-bg-sky-500/10 tw-text-sky-200 tw-ring-sky-400/25",
  },
};

const getVisibilityTone = (
  value: number | null | undefined
): VisibilityTone => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "default";
  }

  if (value >= 85) {
    return "excellent";
  }

  if (value >= 65) {
    return "healthy";
  }

  return value < 35 ? "low" : "default";
};

const getVisibilityToneContext = (
  variant: WaveTrustSignalsVariant
): VisibilityToneContext => {
  if (isInlineSidebarVariant(variant)) {
    return "inline-sidebar";
  }

  return isInlineHeaderVariant(variant) ? "inline-header" : "default";
};

const getVisibilityToneClasses = (
  variant: WaveTrustSignalsVariant,
  value: number | null | undefined
): string =>
  VISIBILITY_TONE_CLASSES[getVisibilityToneContext(variant)][
    getVisibilityTone(value)
  ];

const getHotnessToneClasses = (variant: WaveTrustSignalsVariant): string => {
  if (isInlineSidebarVariant(variant)) {
    return INLINE_STAT_TONE_CLASSES;
  }

  if (isInlineHeaderVariant(variant)) {
    return "tw-text-amber-400 desktop-hover:hover:tw-text-amber-300";
  }

  return "tw-bg-amber-500/10 tw-text-amber-200 tw-ring-amber-400/25";
};

const getRepToneClasses = (
  value: number | null | undefined,
  variant: WaveTrustSignalsVariant
): string => {
  if (isInlineSidebarVariant(variant)) {
    return INLINE_STAT_TONE_CLASSES;
  }

  if (value === null || value === undefined || value === 0) {
    if (isInlineHeaderVariant(variant)) {
      return "tw-text-iron-400 desktop-hover:hover:tw-text-iron-300";
    }

    return "tw-bg-iron-800/80 tw-text-iron-300 tw-ring-iron-600/70";
  }

  if (value > 0) {
    if (isInlineHeaderVariant(variant)) {
      return "tw-text-emerald-400 desktop-hover:hover:tw-text-emerald-300";
    }

    return "tw-bg-emerald-500/10 tw-text-emerald-200 tw-ring-emerald-400/25";
  }

  if (isInlineHeaderVariant(variant)) {
    return "tw-text-rose-400 desktop-hover:hover:tw-text-rose-300";
  }

  return "tw-bg-rose-500/10 tw-text-rose-200 tw-ring-rose-400/25";
};

const getContainerClasses = (
  variant: WaveTrustSignalsVariant,
  mode: WaveTrustSignalsMode,
  className: string | undefined
) => {
  let baseClasses = "tw-flex tw-flex-wrap tw-items-center tw-gap-1.5";
  if (mode === "summary") {
    baseClasses =
      "tw-flex tw-min-w-0 tw-flex-nowrap tw-items-center tw-gap-1.5";
  }

  if (isInlineSidebarVariant(variant)) {
    baseClasses =
      mode === "summary"
        ? "tw-inline-flex tw-min-w-0 tw-items-center tw-gap-[4px] tw-align-middle"
        : "tw-inline-flex tw-items-center tw-gap-[11px] tw-align-middle";
  }

  return [
    baseClasses,
    variant === "sidebar" && mode === "details" ? "tw-mt-1" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
};

const getChipClasses = (
  variant: WaveTrustSignalsVariant,
  mode: WaveTrustSignalsMode,
  toneClasses: string
) => {
  let variantClasses = "tw-gap-1 tw-rounded-md tw-ring-1 tw-ring-inset";
  let sizeClasses = "tw-h-6 tw-px-2 tw-text-[11px] sm:tw-text-xs";

  if (variant === "header-avatar") {
    variantClasses =
      "tw-h-5 tw-min-w-[34px] tw-cursor-help tw-gap-0.5 tw-whitespace-nowrap tw-rounded-md tw-bg-iron-950 tw-px-0.5 tw-py-0 tw-text-[11px] tw-font-semibold tw-leading-4";
    sizeClasses = "";
  } else if (isInlineSidebarVariant(variant)) {
    variantClasses =
      "tw-cursor-help tw-gap-[3px] tw-whitespace-nowrap tw-text-[11px] tw-font-semibold tw-leading-none";
    sizeClasses = "";
  } else if (isInlineHeaderVariant(variant)) {
    variantClasses =
      "tw-min-h-6 tw-min-w-6 tw-cursor-help tw-gap-1 tw-whitespace-nowrap tw-rounded-md tw-bg-transparent tw-px-1 tw-py-0 tw-text-[11px] tw-font-semibold tw-leading-4";
    sizeClasses = "";
  } else if (variant === "sidebar") {
    sizeClasses = "tw-h-5 tw-px-1.5 tw-text-[10px]";
  }

  let summaryClasses = "";
  if (mode === "summary") {
    summaryClasses = "tw-shrink-0 tw-justify-center";
    if (variant === "sidebar") {
      summaryClasses = `${summaryClasses} tw-w-[4.75rem]`;
    } else if (isInlineSidebarVariant(variant)) {
      summaryClasses = `${summaryClasses} tw-min-h-6 tw-min-w-[2.35rem]`;
    }
  }

  return [
    "tw-inline-flex tw-items-center",
    variantClasses,
    sizeClasses,
    summaryClasses,
    toneClasses,
  ].join(" ");
};

const getChipLabelClasses = (variant: WaveTrustSignalsVariant): string => {
  if (isInlineHeaderVariant(variant)) {
    return "tw-text-[11px] tw-font-semibold tw-leading-4 tw-tabular-nums";
  }

  if (isInlineSidebarVariant(variant)) {
    return "tw-text-[11px] tw-font-normal";
  }

  if (variant === "sidebar") {
    return "tw-text-[9px] tw-font-semibold";
  }

  return "tw-text-[10px] tw-font-semibold sm:tw-text-[11px]";
};

const getIconClasses = (variant: WaveTrustSignalsVariant): string => {
  if (variant === "header-avatar") {
    return "tw-size-2.5 tw-flex-shrink-0";
  }
  if (isInlineSidebarVariant(variant)) {
    return "tw-size-[13px] tw-flex-shrink-0";
  }

  if (isInlineHeaderVariant(variant)) {
    return "tw-size-3.5 tw-flex-shrink-0";
  }

  return "tw-size-3.5";
};

const getValueClasses = (variant: WaveTrustSignalsVariant): string => {
  if (isInlineSidebarVariant(variant)) {
    return "tw-font-normal";
  }

  if (isInlineHeaderVariant(variant)) {
    return `tw-text-[11px] ${variant === "header-inline" ? "tw-font-medium" : "tw-font-semibold"} tw-leading-4 tw-tabular-nums`;
  }

  return "tw-tabular-nums";
};

const getSeparatorClasses = (variant: WaveTrustSignalsVariant): string => {
  if (isInlineHeaderVariant(variant)) {
    return "tw-text-[11px] tw-leading-none tw-text-iron-500/70";
  }

  return "";
};

const getTooltipAttributes = (
  tooltipId: string | undefined,
  content: string
): Record<string, string> => {
  if (tooltipId === undefined) {
    return {};
  }

  return {
    "data-tooltip-id": tooltipId,
    "data-tooltip-content": content,
  };
};

const getRepScore = ({
  locale,
  waveRep,
  waveScore,
}: {
  readonly locale: MessageLocale;
  readonly waveRep?: ApiWaveRepSummary | null | undefined;
  readonly waveScore?: ApiWaveScore | null | undefined;
}): string | null => {
  if (waveRep === null || waveRep === undefined) {
    return formatScore(locale, waveScore?.rep_sort_score);
  }

  return formatRep(locale, waveRep.total_rep);
};

export const hasWaveTrustSummaryScore = (
  waveScore?: ApiWaveScore | null | undefined
): boolean => Number.isFinite(waveScore?.visibility_score);

const buildSummaryRepDetail = ({
  locale,
  rawRep,
  repSortScore,
}: {
  readonly locale: MessageLocale;
  readonly rawRep: string | null;
  readonly repSortScore: string | null;
}): string | null => {
  if (rawRep !== null && repSortScore !== null) {
    return t(locale, "waves.score.summary.repRawAndScore", {
      rawRep,
      repSortScore,
    });
  }

  if (rawRep !== null) {
    return t(locale, "waves.score.summary.repRaw", {
      rawRep,
    });
  }

  if (repSortScore !== null) {
    return t(locale, "waves.score.summary.repScore", {
      repSortScore,
    });
  }

  return null;
};

const buildSummaryDetails = ({
  locale,
  visibilityScore,
  qualityScore,
  hotnessScore,
  repSortScore,
  waveRep,
}: {
  readonly locale: MessageLocale;
  readonly visibilityScore: string;
  readonly qualityScore: string | null;
  readonly hotnessScore: string | null;
  readonly repSortScore: string | null;
  readonly waveRep: ApiWaveRepSummary | null | undefined;
}): string[] => {
  const rawRep = formatSignedFullNumber(locale, waveRep?.total_rep);
  const repDetail = buildSummaryRepDetail({ locale, rawRep, repSortScore });

  return [
    t(locale, "waves.score.summary.scoreAria", {
      visibilityScore,
    }),
    ...(qualityScore === null
      ? []
      : [
          t(locale, "waves.score.summary.qualityAria", {
            qualityScore,
          }),
        ]),
    ...(hotnessScore === null
      ? []
      : [
          t(locale, "waves.score.summary.hotnessAria", {
            hotnessScore,
          }),
        ]),
    ...(repDetail === null ? [] : [repDetail]),
  ];
};

const buildHotnessDetails = ({
  locale,
  hotnessScore,
  qualityScore,
}: {
  readonly locale: MessageLocale;
  readonly hotnessScore: string;
  readonly qualityScore: string | null;
}): string[] => {
  return [
    t(locale, "waves.score.details.hotnessTitle", {
      hotnessScore,
    }),
    ...(qualityScore === null
      ? []
      : [
          t(locale, "waves.score.details.qualityInput", {
            qualityScore,
          }),
        ]),
    t(locale, "waves.score.details.recentTrustedActivity"),
    t(locale, "waves.score.details.hotnessQualityGate"),
  ];
};

const buildRepDetails = ({
  locale,
  repSortScore,
  waveRep,
}: {
  readonly locale: MessageLocale;
  readonly repSortScore: string | null;
  readonly waveRep: ApiWaveRepSummary | null | undefined;
}): string[] => {
  const rawRep = formatSignedFullNumber(locale, waveRep?.total_rep);

  return [
    ...(rawRep === null
      ? []
      : [
          t(locale, "waves.score.details.repRaw", {
            rawRep,
          }),
        ]),
    ...(repSortScore === null
      ? []
      : [
          t(locale, "waves.score.details.repScore", {
            repSortScore,
          }),
        ]),
    t(locale, "waves.score.details.repQualityWeight"),
  ];
};

function WaveScoreSummaryPopoverContent({
  learnMoreHref,
  summaryHeader,
  visibilityScore,
  qualityScore,
  hotnessScore,
  repSortScore,
  waveRep,
}: {
  readonly learnMoreHref?: string | undefined;
  readonly summaryHeader?: WaveScoreSummaryHeader | undefined;
  readonly visibilityScore: string;
  readonly qualityScore: string | null;
  readonly hotnessScore: string | null;
  readonly repSortScore: string | null;
  readonly waveRep: ApiWaveRepSummary | null | undefined;
}) {
  const locale = useBrowserLocale();
  const rawRep = formatSignedFullNumber(locale, waveRep?.total_rep);
  const rows = [
    ...(qualityScore === null
      ? []
      : [
          {
            label: t(locale, "waves.score.summary.quality"),
            value: t(locale, "waves.score.summary.qualityValue", {
              qualityScore,
            }),
          },
        ]),
    ...(hotnessScore === null
      ? []
      : [
          {
            label: t(locale, "waves.score.summary.hotness"),
            value: t(locale, "waves.score.summary.hotnessValue", {
              hotnessScore,
            }),
          },
        ]),
    ...(rawRep === null && repSortScore === null
      ? []
      : [
          {
            label: t(locale, "waves.score.summary.waveRep"),
            value:
              rawRep !== null && repSortScore !== null
                ? t(locale, "waves.score.summary.repRawAndScoreValue", {
                    rawRep,
                    repSortScore,
                  })
                : (rawRep ??
                  t(locale, "waves.score.summary.repScoreValue", {
                    repSortScore: repSortScore ?? "",
                  })),
          },
        ]),
  ];

  return (
    <div
      className={`${summaryHeader === undefined ? "tw-w-48" : "tw-w-64"} tw-bg-transparent tw-text-left tw-text-[11px] tw-leading-4 tw-text-iron-300`}
    >
      {summaryHeader !== undefined && (
        <div className="tw-mb-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-pb-2">
          <div
            className="tw-truncate tw-text-sm tw-font-semibold tw-leading-5 tw-text-white"
            title={summaryHeader.title}
          >
            {summaryHeader.title}
          </div>
          {summaryHeader.meta !== undefined && (
            <div className="tw-mt-0.5 tw-flex tw-items-center tw-gap-1.5 tw-text-[11px] tw-leading-4 tw-text-iron-400">
              {summaryHeader.meta}
            </div>
          )}
        </div>
      )}
      <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-3">
        <span className="tw-font-semibold tw-text-white">
          {t(locale, "waves.score.summary.title")}
        </span>
        <span className="tw-font-semibold tw-tabular-nums tw-text-primary-300">
          {visibilityScore}
        </span>
      </div>
      {rows.length > 0 && (
        <div className="tw-mt-1.5 tw-space-y-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-1.5">
          {rows.map((row) => (
            <div
              key={row.label}
              className="tw-[overflow-wrap:anywhere] tw-grid tw-grid-cols-[minmax(0,1fr)_minmax(0,auto)] tw-items-baseline tw-gap-2.5"
            >
              <span className="tw-min-w-0 tw-text-iron-400">{row.label}</span>
              <span className="tw-text-right tw-font-medium tw-tabular-nums tw-text-iron-200">
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}
      {learnMoreHref !== undefined && (
        <Link
          href={learnMoreHref}
          className="desktop-hover:hover:tw-text-primary-200 tw-mt-2 tw-inline-flex tw-min-h-6 tw-items-center tw-rounded-md tw-text-[11px] tw-font-semibold tw-text-primary-300 tw-no-underline tw-transition focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          {t(locale, "waves.score.summary.learnMore")}
        </Link>
      )}
    </div>
  );
}

export function WaveScoreSummaryHoverCard({
  children,
  closeOnContentClick,
  disabled = false,
  learnMoreHref,
  stopClickPropagation,
  summaryHeader,
  triggerDisplay,
  waveRep,
  waveScore,
}: {
  readonly children: ReactElement;
  readonly closeOnContentClick?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly learnMoreHref?: string | undefined;
  readonly stopClickPropagation?: boolean | undefined;
  readonly summaryHeader?: WaveScoreSummaryHeader | undefined;
  readonly triggerDisplay?: "contents" | "inline-flex" | undefined;
  readonly waveRep: ApiWaveRepSummary | null | undefined;
  readonly waveScore: ApiWaveScore | null | undefined;
}) {
  const locale = useBrowserLocale();
  const visibilityScore = formatScore(locale, waveScore?.visibility_score);
  const qualityScore = formatScore(locale, waveScore?.quality_score);
  const hotnessScore = formatScore(locale, waveScore?.hotness_score);
  const repSortScore = formatScore(locale, waveScore?.rep_sort_score);

  if (visibilityScore === null) {
    return children;
  }

  return (
    <HoverCard
      disabled={disabled}
      ariaLabel={t(locale, "waves.score.summary.detailsAriaLabel")}
      placement="bottom"
      delayShow={100}
      delayHide={120}
      hoverTransitionDelay={80}
      offset={8}
      openOnClick
      closeOnContentClick={closeOnContentClick}
      stopClickPropagation={stopClickPropagation}
      triggerDisplay={triggerDisplay}
      contentStyle={{ padding: "10px 12px" }}
      content={
        <WaveScoreSummaryPopoverContent
          learnMoreHref={learnMoreHref}
          summaryHeader={summaryHeader}
          visibilityScore={visibilityScore}
          qualityScore={qualityScore}
          hotnessScore={hotnessScore}
          repSortScore={repSortScore}
          waveRep={waveRep}
        />
      }
    >
      {children}
    </HoverCard>
  );
}

export {
  buildHotnessDetails,
  buildRepDetails,
  buildSummaryDetails,
  formatRepAccessibleValue,
  formatScore,
  getChipClasses,
  getChipLabelClasses,
  getContainerClasses,
  getHotnessToneClasses,
  getIconClasses,
  getRepScore,
  getRepToneClasses,
  getSeparatorClasses,
  getTooltipAttributes,
  getValueClasses,
  getVisibilityToneClasses,
  isInlineHeaderVariant,
  isInlineSidebarVariant,
  isInlineVariant,
  isSidebarVariant,
};
