"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-sidebar";
import type { MouseEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { waveFeatureAttributes } from "@/services/analytics/waveFeatureUsage";
import BrainLeftSidebarWaveDropTime from "./BrainLeftSidebarWaveDropTime";
import { WaveAvatar } from "../web/WebBrainLeftSidebarWave/subcomponents/WaveAvatar";
import { WaveScoreSummaryHoverCard } from "@/components/waves/WaveTrustSignals";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { useHoverIntent } from "@/hooks/useHoverIntent";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

export const HIGHLY_RATED_PREVIEW_MAX_VISIBLE_COUNT = 6 as const;
const PREVIEW_THUMBNAIL_WIDTH_PX = 32;
const PREVIEW_TOUCH_THUMBNAIL_WIDTH_PX = 44;
const PREVIEW_GAP_PX = 12;
const PREVIEW_TOUCH_GAP_PX = 16;

export interface HighlyRatedWavePreviewItem {
  readonly wave: MinimalWave;
  readonly href: string;
  readonly isActive: boolean;
  readonly onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
  readonly onMouseEnter?: (() => void) | undefined;
}

type SetActiveWaveForPreview = (
  waveId: string | null,
  options?: {
    readonly isDirectMessage?: boolean | undefined;
    readonly divider?: number | null | undefined;
  }
) => void;

const isDiscoverablePreviewWave = (wave: MinimalWave) =>
  !wave.isPinned && !wave.isFollowing && !wave.isFollowedSubwaveContainer;

export function getHighlyRatedPreviewWaves({
  activeWaveLookupWaves,
  activeParentWaveId,
  activeWaveId,
  highlyRatedWaves,
}: {
  readonly activeWaveLookupWaves: readonly MinimalWave[];
  readonly activeParentWaveId: string | null | undefined;
  readonly activeWaveId: string | null | undefined;
  readonly highlyRatedWaves: readonly MinimalWave[];
}): MinimalWave[] {
  const discoverableHighlyRatedWaves = highlyRatedWaves.filter(
    isDiscoverablePreviewWave
  );
  const highlyRatedWaveIds = new Set(
    discoverableHighlyRatedWaves.map((wave) => wave.id)
  );
  const findRecoverableWave = (waveId: string | null | undefined) => {
    if (typeof waveId !== "string" || highlyRatedWaveIds.has(waveId)) {
      return undefined;
    }

    const activeWave = activeWaveLookupWaves.find((wave) => wave.id === waveId);

    if (activeWave === undefined || !isDiscoverablePreviewWave(activeWave)) {
      return undefined;
    }

    return activeWave;
  };
  const activeWave =
    findRecoverableWave(activeWaveId) ??
    findRecoverableWave(activeParentWaveId);

  if (activeWave === undefined) {
    return discoverableHighlyRatedWaves;
  }

  return [...discoverableHighlyRatedWaves, activeWave];
}

const isModifiedAnchorClick = (event: MouseEvent<HTMLAnchorElement>) =>
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey ||
  event.button === 1 ||
  event.button === 2;

export function buildHighlyRatedWavePreviewItems({
  activeParentWaveId,
  activeWaveId,
  getHref,
  handleHover,
  hasTouchScreen,
  isDirectMessage,
  onOpen,
  setActiveWave,
  waves,
}: {
  readonly activeParentWaveId: string | null;
  readonly activeWaveId: string | null;
  readonly getHref: (wave: MinimalWave) => string;
  readonly handleHover: (waveId: string) => void;
  readonly hasTouchScreen: boolean;
  readonly isDirectMessage: boolean;
  readonly onOpen: (waveId: string) => void;
  readonly setActiveWave: SetActiveWaveForPreview;
  readonly waves: readonly MinimalWave[];
}): HighlyRatedWavePreviewItem[] {
  return waves.map((wave) => ({
    wave,
    href: getHref(wave),
    isActive: activeWaveId === wave.id || activeParentWaveId === wave.id,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || isModifiedAnchorClick(event)) {
        return;
      }

      event.preventDefault();
      if (!isDirectMessage && wave.id === activeWaveId) return;
      handleHover(wave.id);
      const nextWaveId = wave.id === activeWaveId ? null : wave.id;
      if (nextWaveId !== null) {
        onOpen(nextWaveId);
      }
      setActiveWave(nextWaveId, {
        isDirectMessage,
        divider: nextWaveId === null ? null : wave.firstUnreadDropSerialNo,
      });
    },
    onMouseEnter: hasTouchScreen ? undefined : () => handleHover(wave.id),
  }));
}

const getWaveScoreLabel = (
  locale: SupportedLocale,
  wave: MinimalWave
): string | null => {
  const score = wave.waveScore?.visibility_score;
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return null;
  }

  return formatInteger(locale, Math.round(score));
};

const getScoreBadgeFontSize = (scoreLabel: string) => {
  if (scoreLabel.length >= 5) {
    return 5.6;
  }

  if (scoreLabel.length === 4) {
    return 6.4;
  }

  if (scoreLabel.length === 3) {
    return 7.4;
  }

  return 9.2;
};

const getLatestDropTimestamp = (wave: MinimalWave): number | null =>
  wave.newDropsCount.latestDropTimestamp !== null &&
  wave.newDropsCount.latestDropTimestamp !== 0 &&
  Number.isFinite(wave.newDropsCount.latestDropTimestamp)
    ? wave.newDropsCount.latestDropTimestamp
    : null;

export const getFittingPreviewCount = ({
  isTouchPreview = false,
  itemCount,
  width,
}: {
  readonly isTouchPreview?: boolean | undefined;
  readonly itemCount: number;
  readonly width: number;
}) => {
  const maxVisibleCount = Math.min(
    itemCount,
    HIGHLY_RATED_PREVIEW_MAX_VISIBLE_COUNT
  );

  if (maxVisibleCount <= 0 || width <= 0) {
    return maxVisibleCount;
  }

  const thumbnailWidth = isTouchPreview
    ? PREVIEW_TOUCH_THUMBNAIL_WIDTH_PX
    : PREVIEW_THUMBNAIL_WIDTH_PX;
  const gap = isTouchPreview ? PREVIEW_TOUCH_GAP_PX : PREVIEW_GAP_PX;
  const fittingCount = Math.floor((width + gap) / (thumbnailWidth + gap));

  return Math.max(1, Math.min(maxVisibleCount, fittingCount));
};

const getMaxPreviewItems = (
  previewItems: readonly HighlyRatedWavePreviewItem[]
) => {
  const cappedPreviewItems = previewItems.slice(
    0,
    HIGHLY_RATED_PREVIEW_MAX_VISIBLE_COUNT
  );
  const activePreviewItem = previewItems.find((item) => item.isActive);

  if (
    activePreviewItem === undefined ||
    cappedPreviewItems.some(
      (item) => item.wave.id === activePreviewItem.wave.id
    )
  ) {
    return cappedPreviewItems;
  }

  return [...cappedPreviewItems.slice(0, -1), activePreviewItem];
};

export const getVisibleHighlyRatedPreviewItems = ({
  previewItems,
  visiblePreviewCount,
}: {
  readonly previewItems: readonly HighlyRatedWavePreviewItem[];
  readonly visiblePreviewCount: number;
}) => {
  const maxPreviewItems = getMaxPreviewItems(previewItems);
  const cappedVisibleCount = Math.min(
    maxPreviewItems.length,
    Math.max(0, visiblePreviewCount)
  );
  const activePreviewIndex = maxPreviewItems.findIndex((item) => item.isActive);

  if (
    activePreviewIndex < cappedVisibleCount ||
    cappedVisibleCount >= maxPreviewItems.length
  ) {
    return maxPreviewItems.slice(0, cappedVisibleCount);
  }

  const activePreviewItem = maxPreviewItems[activePreviewIndex];
  if (activePreviewItem === undefined) {
    return maxPreviewItems.slice(0, cappedVisibleCount);
  }

  return [
    ...maxPreviewItems.slice(0, Math.max(0, cappedVisibleCount - 1)),
    activePreviewItem,
  ];
};

function HighlyRatedWavePreviewScoreBadge({
  isTouchPreview,
  scoreLabel,
}: {
  readonly isTouchPreview: boolean;
  readonly scoreLabel: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`tw-absolute ${isTouchPreview ? "-tw-bottom-1.5 -tw-right-2" : "-tw-bottom-1 -tw-right-1.5"} tw-z-20 tw-inline-flex tw-h-6 tw-w-7 tw-cursor-pointer tw-items-center tw-justify-center tw-overflow-visible tw-drop-shadow-[0_3px_6px_rgba(0,0,0,0.35)]`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 32 26"
        className={`tw-pointer-events-none ${isTouchPreview ? "tw-h-6 tw-w-7" : "tw-h-5 tw-w-6"} tw-overflow-visible`}
      >
        <path
          d="M16 2.15 28 6.15v6.7c0 5.45-4.35 9.5-12 11.2-7.65-1.7-12-5.75-12-11.2v-6.7L16 2.15Z"
          className="tw-fill-iron-900 tw-stroke-iron-800"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <text
          x="16"
          y="13.2"
          dominantBaseline="middle"
          textAnchor="middle"
          fontSize={getScoreBadgeFontSize(scoreLabel)}
          fontWeight="700"
          className="tw-fill-iron-300"
        >
          {scoreLabel}
        </text>
      </svg>
    </span>
  );
}

function HighlyRatedWavePreviewLink({
  isTouchPreview,
  item,
  scoreDetailsDisabled,
}: {
  readonly isTouchPreview: boolean;
  readonly item: HighlyRatedWavePreviewItem;
  readonly scoreDetailsDisabled: boolean;
}) {
  const locale = useBrowserLocale();
  const { wave } = item;
  const isDropWave = wave.type !== ApiWaveType.Chat;
  const scoreLabel = getWaveScoreLabel(locale, wave);
  const latestDropTimestamp = getLatestDropTimestamp(wave);
  const linkLabel =
    scoreLabel === null
      ? t(locale, "waves.sidebar.highlyRatedPreviewOpenAriaLabel.none", {
          waveName: wave.name,
        })
      : t(locale, "waves.sidebar.highlyRatedPreviewOpenAriaLabel.withScore", {
          waveName: wave.name,
          score: scoreLabel,
        });
  // Hover prefetches only after the pointer rests on the preview, not while it
  // sweeps across the row. Clicking prefetches right away instead.
  const { schedule: scheduleHoverIntent, cancel: cancelHoverIntent } =
    useHoverIntent();
  const { onMouseEnter } = item;
  const handleMouseEnter = onMouseEnter
    ? () => scheduleHoverIntent(onMouseEnter)
    : undefined;
  const handleLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    cancelHoverIntent();
    item.onClick(event);
    if (event.defaultPrevented || isModifiedAnchorClick(event)) {
      event.stopPropagation();
    }
  };

  return (
    <WaveScoreSummaryHoverCard
      disabled={scoreDetailsDisabled || isTouchPreview}
      closeOnContentClick
      stopClickPropagation
      summaryHeader={{
        title: wave.name,
        meta:
          latestDropTimestamp === null ? (
            <span>{t(locale, "waves.score.summary.noMessagesYet")}</span>
          ) : (
            <>
              <span>{t(locale, "waves.score.summary.lastMessage")}</span>
              <BrainLeftSidebarWaveDropTime time={latestDropTimestamp} />
            </>
          ),
      }}
      triggerDisplay="inline-flex"
      waveRep={wave.waveRep}
      waveScore={wave.waveScore}
    >
      <Link
        href={item.href}
        {...waveFeatureAttributes("sidebar_entry", "recommendations_wave")}
        prefetch={false}
        aria-label={linkLabel}
        aria-current={item.isActive ? "page" : undefined}
        onClick={handleLinkClick}
        {...(handleMouseEnter
          ? { onMouseEnter: handleMouseEnter, onMouseLeave: cancelHoverIntent }
          : {})}
        className={`tw-group/preview tw-relative tw-flex ${isTouchPreview ? "tw-size-11" : "tw-size-8"} tw-flex-shrink-0 tw-cursor-pointer tw-items-center tw-justify-center tw-overflow-visible tw-rounded-full tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400`}
      >
        <WaveAvatar
          dropBadgePlacement="bottom-left"
          isActive={item.isActive}
          isDropWave={isDropWave}
          showNewDropsBadge={false}
          showUnreadDropsBadge={false}
          size={isTouchPreview ? "lg" : "default"}
          wave={wave}
        />
        {scoreLabel !== null && (
          <HighlyRatedWavePreviewScoreBadge
            isTouchPreview={isTouchPreview}
            scoreLabel={scoreLabel}
          />
        )}
        <span
          aria-hidden="true"
          className="tw-absolute tw-left-1/2 tw-top-full tw-mt-2 tw-hidden tw-h-3.5 tw-w-[calc(100%+0.75rem)] -tw-translate-x-1/2 tw-text-center tw-text-[11px] tw-font-normal tw-leading-[14px] tw-text-iron-400 [@media(any-hover:none)]:tw-block"
        >
          <span className="tw-block tw-truncate">{wave.name}</span>
        </span>
      </Link>
    </WaveScoreSummaryHoverCard>
  );
}

export function HighlyRatedWavesToggle({
  isTouchPreview = false,
  compactTouchPadding = false,
  paddingClassName,
  previewItems,
  scoreDetailsDisabled = false,
}: {
  readonly isTouchPreview?: boolean | undefined;
  readonly compactTouchPadding?: boolean | undefined;
  readonly paddingClassName: string;
  readonly previewItems: readonly HighlyRatedWavePreviewItem[];
  readonly scoreDetailsDisabled?: boolean;
}) {
  const previewStripRef = useRef<HTMLDivElement>(null);
  const [visiblePreviewCount, setVisiblePreviewCount] = useState<number>(
    HIGHLY_RATED_PREVIEW_MAX_VISIBLE_COUNT
  );
  const activePreviewItemId =
    previewItems.find((item) => item.isActive)?.wave.id ?? null;

  const updateVisiblePreviewCount = useCallback(() => {
    const width = previewStripRef.current?.clientWidth ?? 0;
    setVisiblePreviewCount(
      getFittingPreviewCount({
        isTouchPreview,
        itemCount: previewItems.length,
        width,
      })
    );
  }, [isTouchPreview, previewItems.length]);

  useEffect(() => {
    const previewStrip = previewStripRef.current;
    if (previewStrip === null) {
      return undefined;
    }

    const animationFrameId = globalThis.requestAnimationFrame(
      updateVisiblePreviewCount
    );

    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(updateVisiblePreviewCount);
      observer.observe(previewStrip);
      return () => {
        globalThis.cancelAnimationFrame(animationFrameId);
        observer.disconnect();
      };
    }

    globalThis.addEventListener("resize", updateVisiblePreviewCount);
    return () => {
      globalThis.cancelAnimationFrame(animationFrameId);
      globalThis.removeEventListener("resize", updateVisiblePreviewCount);
    };
  }, [activePreviewItemId, updateVisiblePreviewCount]);

  const visiblePreviewItems = useMemo(
    () =>
      getVisibleHighlyRatedPreviewItems({
        previewItems,
        visiblePreviewCount,
      }),
    [previewItems, visiblePreviewCount]
  );

  return (
    <div
      className={`${paddingClassName} tw-pt-1 ${isTouchPreview && !compactTouchPadding ? "tw-pb-3" : "tw-pb-1"}`}
    >
      <div
        ref={previewStripRef}
        className={`tw-flex tw-min-w-0 tw-items-center [@media(any-hover:none)]:tw-pb-6 ${isTouchPreview ? "tw-mr-2" : "tw-mr-1.5"} ${visiblePreviewItems.length === HIGHLY_RATED_PREVIEW_MAX_VISIBLE_COUNT ? "tw-justify-between" : "tw-justify-start"} ${isTouchPreview ? "tw-gap-x-4" : "tw-gap-x-3"}`}
      >
        {visiblePreviewItems.map((item) => (
          <HighlyRatedWavePreviewLink
            isTouchPreview={isTouchPreview}
            scoreDetailsDisabled={scoreDetailsDisabled}
            key={item.wave.id}
            item={item}
          />
        ))}
      </div>
    </div>
  );
}
