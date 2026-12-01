import { useCallback, useContext, useEffect, useRef } from "react";
import type { RefObject } from "react";
import Link from "next/link";
import BrainLeftSidebarWaveDropTime from "@/components/brain/left-sidebar/waves/BrainLeftSidebarWaveDropTime";
import BrainLeftSidebarWavePin from "@/components/brain/left-sidebar/waves/BrainLeftSidebarWavePin";
import { PinnedWaveLinkContext } from "@/components/brain/left-sidebar/waves/PinnedWaveLinkContext";
import {
  SidebarSubwavesToggle,
  type SidebarSubwaveRowProps,
} from "@/components/brain/left-sidebar/waves/SidebarSubwavesToggle";
import {
  SidebarParentSubwaveConnector,
  SidebarSubwaveConnector,
} from "@/components/brain/left-sidebar/waves/SidebarSubwaveConnector";
import {
  getSidebarWaveRowLayoutClasses,
  getSidebarWaveRowTextClasses,
  SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES,
} from "@/components/brain/left-sidebar/waves/sidebarWaveRowLayout";
import {
  hasWaveTrustSummaryScore,
  WaveTrustSignals,
} from "@/components/waves/WaveTrustSignals";
import { WaveAvatar } from "./WaveAvatar";
import type { WaveTooltipPlacement } from "./WaveTooltip";
import { WaveTooltip } from "./WaveTooltip";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import { SidebarWaveTouchActions } from "@/components/brain/left-sidebar/waves/SidebarWaveTouchActions";

const SUBWAVE_PREFETCH_HOVER_INTENT_MS = 150;

interface ExpandedWaveProps extends SidebarSubwaveRowProps {
  readonly scoreDetailsDisabled?: boolean | undefined;
  readonly formattedWaveName: string;
  readonly haveNewDrops: boolean;
  readonly href: string;
  readonly isActive: boolean;
  readonly isAnnouncement?: boolean | undefined;
  readonly isDirectMessage?: boolean | undefined;
  readonly phoneMessageRow?: boolean | undefined;
  readonly isDropWave: boolean;
  readonly isPinned: boolean;
  readonly latestDropTimestamp?: number | null | undefined;
  readonly nameRef: RefObject<HTMLDivElement | null>;
  readonly onMouseEnter?: (() => void) | undefined;
  readonly onMouseLeave?: (() => void) | undefined;
  readonly onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  readonly showExpandedTooltip: boolean;
  readonly showPin: boolean;
  readonly tooltipContent: string;
  readonly tooltipId: string;
  readonly tooltipPlacement: WaveTooltipPlacement;
  readonly wave: MinimalWave;
  readonly waveId: string;
}

export const ExpandedWave = ({
  scoreDetailsDisabled = false,
  formattedWaveName,
  haveNewDrops,
  href,
  isActive,
  isAnnouncement = false,
  isDirectMessage = false,
  phoneMessageRow = false,
  isDropWave,
  isPinned,
  latestDropTimestamp,
  nameRef,
  onMouseEnter,
  onMouseLeave,
  onClick,
  showExpandedTooltip,
  showPin,
  tooltipContent,
  tooltipId,
  tooltipPlacement,
  wave,
  waveId,
  depth = 0,
  canExpand = false,
  hasUnreadSubwaves = false,
  subwavesExpanded = false,
  subwavesLoading = false,
  unreadSubwaveDropsCount = 0,
  isLastSubwave = false,
  showSubwaveConnector = false,
  onPrefetchSubwaves,
  onToggleSubwaves,
}: ExpandedWaveProps) => {
  const pinnedLinkProps = useContext(PinnedWaveLinkContext);
  const tooltipAttributes = showExpandedTooltip
    ? {
        "data-tooltip-id": tooltipId,
        "data-tooltip-content": tooltipContent,
      }
    : {};
  const presentLatestDropTimestamp =
    latestDropTimestamp !== null &&
    latestDropTimestamp !== undefined &&
    latestDropTimestamp !== 0 &&
    Number.isFinite(latestDropTimestamp)
      ? latestDropTimestamp
      : null;
  const isChildRow = depth === 1;
  let avatarSize: "default" | "sm" | "phoneRow" = isChildRow ? "sm" : "default";
  if (phoneMessageRow) avatarSize = "phoneRow";
  const shouldShowPinButton = showPin && depth === 0;
  const hasSummaryScore = hasWaveTrustSummaryScore(wave.waveScore);
  const shouldShowDropTime = presentLatestDropTimestamp !== null;
  const rowVerticalPaddingClasses =
    isChildRow || isAnnouncement ? "tw-py-1" : "tw-py-2";
  const contentGapClasses = isChildRow ? "tw-gap-y-0.5" : "tw-gap-y-1";
  const titleTextClasses = isChildRow ? "tw-text-[13px]" : "tw-text-sm";
  const timestampTextClasses = isChildRow ? "tw-text-[11px]" : "tw-text-xs";
  const {
    rowPaddingClasses,
    rowGapClasses,
    linkGapClasses,
    rowHeightClasses,
    guideLineOffsetClasses,
  } = getSidebarWaveRowLayoutClasses({
    isChildRow,
    isAnnouncement,
    isDirectMessage: isDirectMessage && !canExpand,
    phoneMessageRow,
    variant: "web",
  });
  const subwavePrefetchTimerRef = useRef<ReturnType<
    typeof globalThis.setTimeout
  > | null>(null);
  const shouldPrefetchSubwaves = Boolean(
    canExpand && depth === 0 && onPrefetchSubwaves
  );

  const cancelSubwavePrefetch = useCallback(() => {
    if (subwavePrefetchTimerRef.current === null) {
      return;
    }

    globalThis.clearTimeout(subwavePrefetchTimerRef.current);
    subwavePrefetchTimerRef.current = null;
  }, []);

  const scheduleSubwavePrefetch = useCallback(() => {
    if (!shouldPrefetchSubwaves) {
      return;
    }

    cancelSubwavePrefetch();
    subwavePrefetchTimerRef.current = globalThis.setTimeout(() => {
      subwavePrefetchTimerRef.current = null;
      onPrefetchSubwaves?.(waveId);
    }, SUBWAVE_PREFETCH_HOVER_INTENT_MS);
  }, [
    cancelSubwavePrefetch,
    onPrefetchSubwaves,
    shouldPrefetchSubwaves,
    waveId,
  ]);

  const handleRowMouseEnter = useCallback(() => {
    scheduleSubwavePrefetch();
    onMouseEnter?.();
  }, [onMouseEnter, scheduleSubwavePrefetch]);

  const handleRowMouseLeave = useCallback(() => {
    cancelSubwavePrefetch();
    onMouseLeave?.();
  }, [cancelSubwavePrefetch, onMouseLeave]);

  useEffect(() => cancelSubwavePrefetch, [cancelSubwavePrefetch]);

  const { name: nameClasses, weight: weightClass } =
    getSidebarWaveRowTextClasses({
      isActive,
      hasUnread: haveNewDrops,
    });

  return (
    <SidebarWaveTouchActions
      enabled={shouldShowPinButton}
      waveId={waveId}
      isPinned={isPinned}
    >
      <div
        onMouseEnter={handleRowMouseEnter}
        onMouseLeave={handleRowMouseLeave}
        role="group"
        className={`tw-group tw-relative tw-flex tw-items-center ${rowHeightClasses} ${rowGapClasses} ${rowPaddingClasses} ${phoneMessageRow ? "tw-py-2.5" : rowVerticalPaddingClasses} tw-transition-colors tw-duration-200 tw-ease-out ${
          isActive
            ? "tw-bg-iron-700/60 desktop-hover:hover:tw-bg-iron-700/70"
            : "desktop-hover:hover:tw-bg-iron-900/80"
        }`}
      >
        {onToggleSubwaves && (
          <SidebarSubwavesToggle
            isExpanded={subwavesExpanded}
            isLoading={subwavesLoading}
            onClick={() => onToggleSubwaves(waveId)}
            parentWaveName={wave.name}
            unreadDropsCount={unreadSubwaveDropsCount}
          />
        )}
        {!isChildRow && showSubwaveConnector && (
          <SidebarParentSubwaveConnector
            guideLineOffsetClasses={SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES}
          />
        )}
        {isChildRow && (
          <SidebarSubwaveConnector
            guideLineOffsetClasses={guideLineOffsetClasses}
            isLastSubwave={isLastSubwave}
          />
        )}
        <div
          className={`tw-flex tw-min-w-0 tw-flex-1 ${linkGapClasses} tw-transition-colors tw-duration-200 tw-ease-out ${weightClass} ${nameClasses}`}
        >
          <div
            aria-hidden="true"
            data-testid="sidebar-wave-avatar"
            className={`tw-relative tw-flex-shrink-0 ${onToggleSubwaves ? "touch-only:tw-self-center" : ""}`}
          >
            <WaveAvatar
              isActive={isActive}
              isAnnouncement={isAnnouncement}
              isDropWave={isDropWave}
              showNewDropsBadge={!isActive && haveNewDrops}
              wave={wave}
              size={avatarSize}
            />
            {hasUnreadSubwaves && !canExpand && (
              <span
                aria-hidden="true"
                className="tw-absolute tw-right-[-3px] tw-top-[-3px] tw-size-2.5 tw-rounded-full tw-border tw-border-solid tw-border-iron-950 tw-bg-primary-400"
              />
            )}
          </div>
          <div className="tw-min-w-0 tw-flex-1">
            <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-2">
              <div
                className={`tw-flex tw-min-w-0 tw-flex-1 tw-flex-col ${contentGapClasses}`}
              >
                <div className="-tw-mt-0.5 tw-flex tw-min-w-0 tw-items-center tw-gap-1.5">
                  <Link
                    {...pinnedLinkProps}
                    href={href}
                    prefetch={false}
                    onClick={onClick}
                    className={`tw-static tw-block tw-min-w-0 tw-flex-shrink tw-no-underline before:tw-absolute before:tw-inset-0 before:tw-z-[5] before:tw-content-[''] focus-visible:tw-outline-none focus-visible:before:tw-ring-2 focus-visible:before:tw-ring-inset focus-visible:before:tw-ring-primary-400 ${nameClasses}`}
                  >
                    <div
                      ref={nameRef}
                      className={`tw-relative tw-z-[6] tw-truncate ${phoneMessageRow ? "tw-text-[15px] tw-font-semibold" : titleTextClasses} tw-leading-tight`}
                      {...tooltipAttributes}
                    >
                      {formattedWaveName}
                    </div>
                  </Link>
                </div>
                {shouldShowDropTime && (
                  <div
                    className={`tw-inline-flex tw-min-w-0 tw-items-center tw-whitespace-nowrap ${timestampTextClasses} tw-font-normal tw-leading-tight tw-transition-colors tw-duration-200 ${
                      isActive
                        ? "tw-text-iron-400 desktop-hover:group-hover:tw-text-iron-400"
                        : "tw-text-iron-500 desktop-hover:group-hover:tw-text-iron-500"
                    }`}
                  >
                    <BrainLeftSidebarWaveDropTime
                      time={presentLatestDropTimestamp}
                    />
                  </div>
                )}
              </div>
              {(hasSummaryScore || shouldShowPinButton) && (
                <div className="tw-relative tw-z-10 tw-ml-auto tw-flex tw-shrink-0 tw-items-center tw-gap-0.5">
                  {shouldShowPinButton && (
                    <BrainLeftSidebarWavePin
                      waveId={waveId}
                      isPinned={isPinned}
                      compact
                      className="tw-shrink-0"
                    />
                  )}
                  {hasSummaryScore && (
                    <WaveTrustSignals
                      scoreDetailsDisabled={scoreDetailsDisabled}
                      waveRep={wave.waveRep}
                      waveScore={wave.waveScore}
                      variant="sidebar-inline"
                      mode="summary"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        {showExpandedTooltip && (
          <WaveTooltip id={tooltipId} place={tooltipPlacement}>
            {tooltipContent}
          </WaveTooltip>
        )}
      </div>
    </SidebarWaveTouchActions>
  );
};
