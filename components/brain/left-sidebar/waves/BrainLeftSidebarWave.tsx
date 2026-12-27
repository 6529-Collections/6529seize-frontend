"use client";

import WavePicture from "@/components/waves/WavePicture";
import {
  hasWaveTrustSummaryScore,
  WaveTrustSignals,
} from "@/components/waves/WaveTrustSignals";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { formatWaveName } from "@/helpers/waves/wave-name.helpers";
import { useHoverIntent } from "@/hooks/useHoverIntent";
import { usePrefetchWaveData } from "@/hooks/usePrefetchWaveData";
import { BellSlashIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import React, { memo, useCallback, useContext, useMemo } from "react";
import {
  getWaveHomeRoute,
  getWaveRoute,
} from "../../../../helpers/navigation.helpers";
import useDeviceInfo from "../../../../hooks/useDeviceInfo";
import BrainLeftSidebarWaveDropTime from "./BrainLeftSidebarWaveDropTime";
import BrainLeftSidebarWavePin from "./BrainLeftSidebarWavePin";
import { PinnedWaveLinkContext } from "./PinnedWaveLinkContext";
import { AnnouncementWaveIcon } from "./SidebarIconTile";
import {
  SidebarSubwavesToggle,
  type SidebarSubwaveRowProps,
} from "./SidebarSubwavesToggle";
import {
  SidebarParentSubwaveConnector,
  SidebarSubwaveConnector,
} from "./SidebarSubwaveConnector";
import {
  getSidebarWaveRowLayoutClasses,
  getSidebarWaveRowTextClasses,
  SIDEBAR_SUBWAVE_GUIDE_LINE_OFFSET_CLASSES,
} from "./sidebarWaveRowLayout";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import { hasUnreadWaveDrops } from "./sidebarWaveListUtils";
import { SidebarWaveTouchActions } from "./SidebarWaveTouchActions";

interface BrainLeftSidebarWaveProps extends SidebarSubwaveRowProps {
  readonly scoreDetailsDisabled?: boolean | undefined;
  readonly isAnnouncement?: boolean | undefined;
  readonly wave: MinimalWave;
  readonly onHover: (waveId: string) => void;
  readonly showPin?: boolean | undefined;
  readonly isDirectMessage?: boolean | undefined;
  readonly phoneMessageRow?: boolean | undefined;
  readonly onExpandSubwaves?: ((waveId: string) => void) | undefined;
}

const getPresentNumber = (value: number | null): number | null => {
  if (value === null || value === 0 || !Number.isFinite(value)) {
    return null;
  }

  return value;
};

const DROP_ICON_CLASSES = "tw-size-2.5 tw-flex-shrink-0 tw-text-[#E8D48A]";
const UNREAD_BADGE_CLASSES =
  "tw-absolute tw-right-[-4px] tw-top-[-4px] tw-flex tw-h-4 tw-min-w-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-primary-500 tw-px-1 tw-text-[10px] tw-font-medium tw-text-white tw-shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_6px_14px_rgba(0,0,0,0.32)]";
const MUTED_BADGE_CLASSES =
  "tw-absolute tw-right-[-4px] tw-top-[-4px] tw-flex tw-size-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-800 tw-text-iron-300 tw-shadow-sm";
const MUTED_ICON_CLASSES = "tw-size-2.5 tw-flex-shrink-0";

const isModifiedAnchorClick = (event: React.MouseEvent<HTMLAnchorElement>) =>
  event.metaKey ||
  event.ctrlKey ||
  event.shiftKey ||
  event.altKey ||
  event.button === 1;

const getRowPresentationClasses = (
  isChildRow: boolean,
  isAnnouncement: boolean,
  phoneMessageRow: boolean
) => {
  if (isChildRow) {
    return {
      avatarSizeClasses: "tw-size-7",
      activeRingClasses:
        "tw-ring-1 tw-ring-offset-1 tw-ring-offset-iron-900 tw-ring-primary-400",
      dropBadgeClasses:
        "tw-absolute tw-bottom-[-1px] tw-right-[-1px] tw-flex tw-size-3.5 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-950 tw-shadow-lg",
      rowVerticalPaddingClasses: "tw-py-1",
      contentGapClasses: "tw-gap-y-0.5",
      titleTextClasses: "tw-text-[13px]",
      timestampTextClasses: "tw-text-[11px]",
    };
  }

  return {
    avatarSizeClasses: "tw-size-8",
    activeRingClasses:
      "tw-ring-1 tw-ring-offset-2 tw-ring-offset-iron-900 tw-ring-primary-400",
    dropBadgeClasses:
      "tw-absolute tw-bottom-[-2px] tw-right-[-2px] tw-flex tw-size-3.5 tw-items-center tw-justify-center tw-rounded-full tw-bg-iron-950 tw-shadow-lg",
    rowVerticalPaddingClasses: isAnnouncement ? "tw-py-1" : "tw-py-2",
    contentGapClasses: "tw-gap-y-1",
    titleTextClasses: phoneMessageRow
      ? "tw-text-[15px] tw-font-semibold"
      : "tw-text-sm [@media(any-hover:none)]:tw-text-[13px]",
    timestampTextClasses: "tw-text-xs [@media(any-hover:none)]:tw-text-[11px]",
  };
};

const BrainLeftSidebarWave: React.FC<BrainLeftSidebarWaveProps> = ({
  scoreDetailsDisabled = false,
  isAnnouncement = false,
  wave,
  onHover,
  showPin = true,
  isDirectMessage = false,
  phoneMessageRow = false,
  depth = 0,
  canExpand = false,
  hasUnreadSubwaves = false,
  subwavesExpanded = false,
  subwavesLoading = false,
  unreadSubwaveDropsCount = 0,
  isLastSubwave = false,
  showSubwaveConnector = false,
  onExpandSubwaves,
  onPrefetchSubwaves,
  onToggleSubwaves,
}) => {
  const pinnedLinkProps = useContext(PinnedWaveLinkContext);
  const { activeWave } = useMyStream();
  const { id: activeWaveId, set: setActiveWave } = activeWave;
  const prefetchWaveData = usePrefetchWaveData();
  const { isApp, hasTouchScreen } = useDeviceInfo();
  const isDropWave = wave.type !== ApiWaveType.Chat;
  const firstUnreadDropSerialNo = getPresentNumber(
    wave.firstUnreadDropSerialNo
  );
  const latestDropTimestamp = getPresentNumber(
    wave.newDropsCount.latestDropTimestamp
  );
  const hasSummaryScore = hasWaveTrustSummaryScore(wave.waveScore);
  const shouldShowDropTime = latestDropTimestamp !== null;

  const formattedWaveName = useMemo(() => formatWaveName(wave), [wave]);

  const href = useMemo(() => {
    if (isDirectMessage && activeWaveId === wave.id) {
      return getWaveHomeRoute({ isDirectMessage, isApp });
    }
    return getWaveRoute({
      waveId: wave.id,
      extraParams:
        firstUnreadDropSerialNo !== null
          ? { divider: String(firstUnreadDropSerialNo) }
          : undefined,
      isDirectMessage,
      isApp,
    });
  }, [activeWaveId, isApp, isDirectMessage, wave.id, firstUnreadDropSerialNo]);

  const unreadCount = Math.max(wave.unreadDropsCount, wave.newDropsCount.count);
  const haveNewDrops = hasUnreadWaveDrops(wave);

  const onWaveHover = useCallback(() => {
    if (wave.id !== activeWaveId) {
      onHover(wave.id);
      prefetchWaveData(wave.id);
    }
  }, [activeWaveId, onHover, prefetchWaveData, wave.id]);

  const isActive = wave.id === activeWaveId;
  const shouldPrefetchSubwaves = Boolean(
    canExpand && depth === 0 && !hasTouchScreen && onPrefetchSubwaves
  );

  // Prefetch only once the pointer has rested on the row, not while it sweeps
  // across the list.
  const { schedule: scheduleHoverIntent, cancel: cancelHoverIntent } =
    useHoverIntent();

  const handleRowMouseEnter = useCallback(() => {
    scheduleHoverIntent(() => {
      if (shouldPrefetchSubwaves) {
        onPrefetchSubwaves?.(wave.id);
      }
      onWaveHover();
    });
  }, [
    onPrefetchSubwaves,
    onWaveHover,
    scheduleHoverIntent,
    shouldPrefetchSubwaves,
    wave.id,
  ]);

  const handleWaveClick = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented) return;
      if (isModifiedAnchorClick(event)) {
        return;
      }
      event.preventDefault();
      cancelHoverIntent();
      if (!isDirectMessage && wave.id === activeWaveId) return;
      onWaveHover();
      const nextWaveId = wave.id === activeWaveId ? null : wave.id;
      if (nextWaveId !== null) {
        onExpandSubwaves?.(nextWaveId);
      }
      setActiveWave(nextWaveId, {
        isDirectMessage,
        divider: nextWaveId !== null ? firstUnreadDropSerialNo : null,
      });
    },
    [
      setActiveWave,
      activeWaveId,
      cancelHoverIntent,
      isDirectMessage,
      onExpandSubwaves,
      onWaveHover,
      wave.id,
      firstUnreadDropSerialNo,
    ]
  );

  const getAvatarRingClasses = () => {
    if (isActive) return activeRingClasses;
    return "tw-ring-1 tw-ring-iron-700";
  };

  const isChildRow = depth === 1;
  const shouldShowPinButton = showPin && depth === 0;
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
    hasSubwaveToggle: onToggleSubwaves !== undefined,
    variant: isApp ? "native" : "app",
  });
  const {
    avatarSizeClasses,
    activeRingClasses,
    dropBadgeClasses,
    rowVerticalPaddingClasses,
    contentGapClasses,
    titleTextClasses,
    timestampTextClasses,
  } = getRowPresentationClasses(isChildRow, isAnnouncement, phoneMessageRow);

  const { name: nameClasses, weight: weightClass } =
    getSidebarWaveRowTextClasses({
      isActive,
      hasUnread: haveNewDrops,
    });

  return (
    <SidebarWaveTouchActions
      enabled={shouldShowPinButton && !isDirectMessage}
      waveId={wave.id}
      isPinned={!!wave.isPinned}
    >
      <div
        {...(!hasTouchScreen && {
          onMouseEnter: handleRowMouseEnter,
          onMouseLeave: cancelHoverIntent,
        })}
        className={`tw-group tw-relative tw-flex tw-items-center ${rowHeightClasses} ${rowGapClasses} ${rowPaddingClasses} ${phoneMessageRow ? "tw-py-2.5" : rowVerticalPaddingClasses} tw-transition-colors tw-duration-200 tw-ease-out ${
          isActive
            ? "tw-bg-iron-700/50 desktop-hover:hover:tw-bg-iron-700/70"
            : "desktop-hover:hover:tw-bg-iron-900/80"
        }`}
      >
        {onToggleSubwaves && (
          <SidebarSubwavesToggle
            isExpanded={subwavesExpanded}
            isLoading={subwavesLoading}
            onClick={() => onToggleSubwaves(wave.id)}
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
          className={`tw-flex tw-min-w-0 tw-flex-1 ${linkGapClasses} tw-transition-colors tw-duration-200 tw-ease-out ${nameClasses}`}
        >
          <div
            aria-hidden="true"
            data-testid="sidebar-wave-avatar"
            className={`tw-relative tw-flex-shrink-0 ${onToggleSubwaves ? "touch-only:tw-self-center" : ""}`}
          >
            <div
              className={`tw-relative ${avatarSizeClasses} ${
                isAnnouncement ? "tw-rounded-lg" : "tw-rounded-full"
              } tw-transition tw-duration-300 desktop-hover:group-hover:tw-brightness-110 ${
                isAnnouncement ? "" : getAvatarRingClasses()
              } ${
                isAnnouncement || isActive || haveNewDrops
                  ? "tw-opacity-100"
                  : "tw-opacity-80 desktop-hover:group-hover:tw-opacity-100"
              }`}
            >
              {isAnnouncement ? (
                <AnnouncementWaveIcon />
              ) : (
                <WavePicture
                  name={wave.name}
                  picture={wave.picture}
                  contributors={wave.contributors}
                />
              )}
              {isDropWave && (
                <div className={dropBadgeClasses}>
                  <svg
                    className={DROP_ICON_CLASSES}
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 576 512"
                  >
                    <path
                      fill="currentColor"
                      d="M400 0L176 0c-26.5 0-48.1 21.8-47.1 48.2c.2 5.3 .4 10.6 .7 15.8L24 64C10.7 64 0 74.7 0 88c0 92.6 33.5 157 78.5 200.7c44.3 43.1 98.3 64.8 138.1 75.8c23.4 6.5 39.4 26 39.4 45.6c0 20.9-17 37.9-37.9 37.9L192 448c-17.7 0-32 14.3-32 32s14.3 32 32 32l192 0c17.7 0 32-14.3 32-32s-14.3-32-32-32l-26.1 0C337 448 320 431 320 410.1c0-19.6 15.9-39.2 39.4-45.6c39.9-11 93.9-32.7 138.2-75.8C542.5 245 576 180.6 576 88c0-13.3-10.7-24-24-24L446.4 64c.3-5.2 .5-10.4 .7-15.8C448.1 21.8 426.5 0 400 0zM48.9 112l84.4 0c9.1 90.1 29.2 150.3 51.9 190.6c-24.9-11-50.8-26.5-73.2-48.3c-32-31.1-58-76-63-142.3zM464.1 254.3c-22.4 21.8-48.3 37.3-73.2 48.3c22.7-40.3 42.8-100.5 51.9-190.6l84.4 0c-5.1 66.3-31.1 111.2-63 142.3z"
                    />
                  </svg>
                </div>
              )}
              {!isActive && haveNewDrops && !wave.isMuted && (
                <div className={UNREAD_BADGE_CLASSES}>
                  {unreadCount > 99 ? "99+" : unreadCount}
                </div>
              )}
              {wave.isMuted && (
                <div
                  data-testid="wave-muted-badge"
                  className={MUTED_BADGE_CLASSES}
                >
                  <BellSlashIcon
                    aria-hidden="true"
                    className={MUTED_ICON_CLASSES}
                  />
                </div>
              )}
            </div>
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
                    onClick={handleWaveClick}
                    className={`tw-static tw-block tw-min-w-0 tw-flex-shrink tw-no-underline before:tw-absolute before:tw-inset-0 before:tw-z-[5] before:tw-content-[''] focus-visible:tw-outline-none focus-visible:before:tw-ring-2 focus-visible:before:tw-ring-inset focus-visible:before:tw-ring-primary-400 ${isApp ? "active:before:tw-bg-white/[0.08]" : ""} ${nameClasses}`}
                  >
                    <span
                      className={`tw-relative tw-z-[6] tw-block tw-truncate ${titleTextClasses} ${phoneMessageRow ? "" : weightClass} tw-leading-tight`}
                    >
                      {formattedWaveName}
                    </span>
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
                    <BrainLeftSidebarWaveDropTime time={latestDropTimestamp} />
                  </div>
                )}
              </div>
              {(hasSummaryScore || shouldShowPinButton) && (
                <div className="tw-relative tw-z-10 tw-ml-auto tw-flex tw-shrink-0 tw-items-center tw-gap-0.5">
                  {shouldShowPinButton && (
                    <BrainLeftSidebarWavePin
                      waveId={wave.id}
                      isPinned={!!wave.isPinned}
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
      </div>
    </SidebarWaveTouchActions>
  );
};

// Rows re-render only when their own wave object or props change; live unread
// values give the receiving wave a new object and leave the others alone.
export default memo(BrainLeftSidebarWave);
