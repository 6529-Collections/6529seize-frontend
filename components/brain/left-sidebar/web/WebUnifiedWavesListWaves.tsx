"use client";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-sidebar";
import { SidebarAnnouncementSkeleton } from "@/components/brain/left-sidebar/waves/SidebarDiscoverySkeletons";
import { SidebarDiscovery } from "@/components/brain/left-sidebar/waves/SidebarDiscovery";
import {
  SidebarWaveNavigationControls,
  SidebarWaveSearchResults,
} from "@/components/brain/left-sidebar/waves/SidebarWaveNavigation";
import { useSidebarWaveNavigation } from "@/hooks/useSidebarWaveNavigation";

import Button from "@/components/utils/button/Button";
import {
  COMPACT_ACTION_BUTTON_SIZE_CLASS,
  COMPACT_ACTION_ICON_CLASS,
  COMPACT_ACTION_ICON_STROKE_WIDTH,
  COMPACT_ACTION_TOUCH_TARGET_CLASS,
} from "@/components/utils/button/compactActionButtonStyles";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import useCreateModalState from "@/hooks/useCreateModalState";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useLoadActiveSidebarParentSubwaves } from "@/hooks/useLoadActiveSidebarParentSubwaves";
import { useLoadPersistedExpandedSubwaves } from "@/hooks/useLoadPersistedExpandedSubwaves";
import { useActiveSubwaveParentHint } from "@/hooks/useActiveSubwaveParentHint";
import { useRevealActiveSidebarWave } from "@/hooks/useRevealActiveSidebarWave";
import { usePrefetchWaveData } from "@/hooks/usePrefetchWaveData";
import { PlusIcon } from "@heroicons/react/24/outline";
import React, { useCallback, useMemo, useRef } from "react";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import type { VirtualItem } from "../../../../hooks/useVirtualizedWaves";
import { useVirtualizedWaves } from "../../../../hooks/useVirtualizedWaves";
import {
  buildHighlyRatedWavePreviewItems,
  getHighlyRatedPreviewWaves,
} from "../waves/HighlyRatedWavesToggle";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { usePinnedSidebarList } from "../waves/SidebarPinnedWaves";
import { SidebarWaveRowsSection } from "../waves/SidebarWaveRowsSection";
import SectionHeader from "../waves/SectionHeader";
import { SidebarWaveTreeRowTransition } from "../waves/SidebarWaveTreeRowTransition";
import WebBrainLeftSidebarWave from "./WebBrainLeftSidebarWave";
import { PHONE_MESSAGE_ROW_HEIGHT } from "../waves/sidebarWaveRowLayout";
import {
  PROFILE_FEED_TOOLTIP_ID,
  WebProfileFeedShortcut,
} from "./WebProfileFeedShortcut";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";
import { useSeizeSettingsOptional } from "@/contexts/SeizeSettingsContext";
import {
  useSidebarWaveTree,
  type SidebarWaveTreeRow,
} from "@/hooks/useSidebarWaveTree";
import {
  useAnimatedSidebarWaveRows,
  getParentIdsWithVisibleSubwaveRows,
  type AnimatedSidebarWaveTreeRow,
} from "@/hooks/useAnimatedSidebarWaveRows";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import {
  groupSidebarWavesForView,
  isValidSidebarWave,
  prioritizeActiveWaveContainer,
} from "../waves/sidebarWaveListUtils";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

const EMPTY_WAVES_PLACEHOLDER_HEIGHT = "48px" as const;

const WAVE_ROW_HEIGHT_DEFAULT = 62 as const;
const WAVE_ROW_HEIGHT_COLLAPSED = 44 as const;
const DIRECT_MESSAGE_ROW_HEIGHT_COLLAPSED = 52 as const;
const SUBWAVE_ROW_HEIGHT = 48 as const;
const COLLAPSING_SUBWAVE_ROW_HEIGHT = 1 as const;

function getVirtualizedAriaLabel({
  locale,
  isDirectMessage,
  isJoinedFilterActive,
}: {
  readonly locale: SupportedLocale;
  readonly isDirectMessage: boolean;
  readonly isJoinedFilterActive: boolean;
}) {
  if (isDirectMessage) {
    return t(locale, "waves.sidebar.directMessagesAriaLabel");
  }

  if (isJoinedFilterActive) {
    return t(locale, "waves.sidebar.followingListAriaLabel");
  }

  return t(locale, "waves.sidebar.allRecentActivityAriaLabel");
}

function getVirtualizedKey({
  isDirectMessage,
}: {
  readonly isDirectMessage: boolean;
}) {
  if (isDirectMessage) {
    return "web-direct-message-conversations";
  }

  return "web-unified-waves";
}

function getSectionClassName(isCollapsed: boolean) {
  return isCollapsed
    ? "tw-flex tw-flex-col tw-items-center"
    : "tw-flex tw-flex-col";
}

function getBaseRowHeight(isCollapsed: boolean, isDirectMessage: boolean) {
  if (!isCollapsed) return WAVE_ROW_HEIGHT_DEFAULT;
  return isDirectMessage
    ? DIRECT_MESSAGE_ROW_HEIGHT_COLLAPSED
    : WAVE_ROW_HEIGHT_COLLAPSED;
}

interface WebUnifiedWavesListWavesProps {
  readonly isLoading?: boolean;
  readonly announceListLoading?: boolean;
  readonly waves: MinimalWave[];
  readonly onHover: (waveId: string) => void;
  readonly hideHeaders?: boolean | undefined;
  readonly hideToggle?: boolean | undefined;
  readonly hidePin?: boolean | undefined;
  readonly scrollContainerRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly basePath?: string | undefined;
  readonly isCollapsed?: boolean | undefined;
  readonly showProfileFeedShortcut?: boolean | undefined;
  readonly isDirectMessage?: boolean | undefined;
  readonly phoneRows?: boolean | undefined;
  readonly sentinelRef: React.RefObject<HTMLDivElement | null>;
}

function CreateWaveButton({
  onClick,
  compact = false,
}: {
  readonly onClick: () => void;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const label = t(locale, "waves.sidebar.createWave");
  return (
    <Button
      variant="primary"
      size={null}
      onClick={onClick}
      aria-label={label}
      data-wave-typography="preserve"
      data-tooltip-id="create-wave-tooltip"
      data-tooltip-content={label}
      className={`${COMPACT_ACTION_TOUCH_TARGET_CLASS} ${
        compact
          ? "tw-size-8 tw-p-0"
          : `${COMPACT_ACTION_BUTTON_SIZE_CLASS} tw-py-0`
      }`}
    >
      <PlusIcon
        className={COMPACT_ACTION_ICON_CLASS}
        strokeWidth={COMPACT_ACTION_ICON_STROKE_WIDTH}
        aria-hidden="true"
      />
      {!compact && <span>{label}</span>}
    </Button>
  );
}

function WebWavesListHeader({
  basePath,
  showProfileFeedShortcut,
  headerPaddingClassName,
  isCollapsed,
  onCreateWave,
  showCreateWaveButton,
}: {
  readonly basePath: string;
  readonly showProfileFeedShortcut: boolean;
  readonly headerPaddingClassName: string;
  readonly isCollapsed: boolean;
  readonly onCreateWave: () => void;
  readonly showCreateWaveButton: boolean;
}) {
  const locale = useBrowserLocale();
  if (isCollapsed) {
    if (!showCreateWaveButton) {
      return null;
    }

    return (
      <div className="tw-mt-5 tw-flex tw-h-11 tw-shrink-0 tw-items-center tw-justify-center tw-px-2">
        <CreateWaveButton onClick={onCreateWave} compact />
      </div>
    );
  }

  return (
    <SectionHeader
      label={t(locale, "navigation.primary.waves")}
      paddingClassName={`${headerPaddingClassName} tw-pb-2`}
      rightContent={
        <div className="tw-flex tw-items-center tw-gap-x-2">
          {showProfileFeedShortcut && (
            <WebProfileFeedShortcut basePath={basePath} isCollapsed={false} />
          )}
          {showCreateWaveButton && <CreateWaveButton onClick={onCreateWave} />}
        </div>
      }
    />
  );
}

const isVisibleSectionRow = ({
  row,
  sectionName,
}: {
  readonly row: SidebarWaveTreeRow;
  readonly sectionName: string;
}) => {
  const wave = row.wave;

  if (isValidSidebarWave(wave)) {
    return true;
  }

  console.warn(`Invalid ${sectionName} wave object`, wave);
  return false;
};

const WebUnifiedWavesListWaves: React.FC<WebUnifiedWavesListWavesProps> = ({
  isLoading = false,
  announceListLoading = false,
  waves,
  onHover,
  hideHeaders = false,
  hideToggle = false,
  hidePin = false,
  scrollContainerRef,
  basePath = "/waves",
  isCollapsed = false,
  showProfileFeedShortcut = true,
  isDirectMessage = false,
  phoneRows = false,
  sentinelRef,
}) => {
  const locale = useBrowserLocale();
  const listContainerRef = useRef<HTMLDivElement>(null);
  const { openWave, isApp } = useCreateModalState();
  const isTouchDevice = useIsTouchDevice();
  const prefetchWaveData = usePrefetchWaveData();
  const seizeSettings = useSeizeSettingsOptional();
  const { activeWave, waves: streamWaves } = useMyStream();
  const {
    id: activeWaveId,
    parentWaveId: activeParentWaveId,
    set: setActiveWave,
  } = activeWave;
  // Falls back to the persisted hint while the live parent is still loading
  // after a cold reload, so the active subwave expands/highlights without the
  // fetch-waterfall flicker.
  const effectiveActiveParentWaveId = useActiveSubwaveParentHint(
    activeWaveId,
    activeParentWaveId
  );
  const { topLevelWaves, getRows, expandParent, toggleParent } =
    useSidebarWaveTree({
      waves,
      activeWaveId: activeWave.id,
      activeParentWaveId: effectiveActiveParentWaveId,
      loadingSubwaveParentIds: streamWaves.loadingSubwaveParentIds,
      onParentExpand: streamWaves.loadSubwavesForParent,
      showExpandedSubwaves: !isCollapsed,
    });
  useLoadActiveSidebarParentSubwaves({
    activeParentWaveId: effectiveActiveParentWaveId,
    waves,
  });
  useLoadPersistedExpandedSubwaves({ waves });

  const showCreateWaveButton = !isApp;
  const shouldShowProfileFeedShortcut = !hideHeaders && showProfileFeedShortcut;

  const { announcementWaves, highlyRatedWaves } = useMemo(
    () =>
      groupSidebarWavesForView({
        isAnnouncementsWave:
          seizeSettings === null
            ? undefined
            : (waveId) => seizeSettings.isAnnouncementsWave(waveId),
        isDirectMessage,
        waves: topLevelWaves,
      }),
    [topLevelWaves, seizeSettings, isDirectMessage]
  );

  const collectionWaves = useMemo(
    () =>
      topLevelWaves.filter(
        (wave) => !announcementWaves.some((item) => item.id === wave.id)
      ),
    [topLevelWaves, announcementWaves]
  );
  const navigation = useSidebarWaveNavigation({
    waves: collectionWaves,
    pinnedWaveOrder: streamWaves.pinnedWaveOrder,
    scrollContainerRef: scrollContainerRef ?? listContainerRef,
    enabled: !isDirectMessage && !isCollapsed,
    activeContainerId: effectiveActiveParentWaveId ?? activeWaveId,
  });
  const isPinnedCollection =
    navigation.collection === "pinned" && !isDirectMessage && !isCollapsed;
  const collectionLoading =
    isLoading ||
    (navigation.collection === "pinned" &&
      streamWaves.isPinnedWavesLoading === true);
  const loadingEmptyCollection =
    collectionLoading && navigation.visibleWaves.length === 0;
  const hasNavigationStatus =
    !isCollapsed &&
    !hideToggle &&
    navigation.canUseCollections &&
    loadingEmptyCollection;
  const announcementRows = useMemo(
    () => getRows(announcementWaves),
    [announcementWaves, getRows]
  );
  const activeContainerWaveId =
    isDirectMessage || isPinnedCollection ? null : effectiveActiveParentWaveId;
  const prioritizedAllWaves = useMemo(
    () =>
      prioritizeActiveWaveContainer(
        navigation.visibleWaves,
        activeContainerWaveId
      ),
    [activeContainerWaveId, navigation.visibleWaves]
  );
  const allRows = useMemo(
    () => getRows(prioritizedAllWaves),
    [getRows, prioritizedAllWaves]
  );
  const rowAnimationOptions = useMemo(
    () => ({ keepExitingRows: !isCollapsed }),
    [isCollapsed]
  );
  const animatedAnnouncementRows = useAnimatedSidebarWaveRows(
    announcementRows,
    rowAnimationOptions
  );
  const animatedAllRows = useAnimatedSidebarWaveRows(
    allRows,
    rowAnimationOptions
  );
  const announcementParentsWithVisibleSubwaves = useMemo(
    () => getParentIdsWithVisibleSubwaveRows(animatedAnnouncementRows),
    [animatedAnnouncementRows]
  );
  const virtualizedParentsWithVisibleSubwaves = useMemo(
    () => getParentIdsWithVisibleSubwaveRows(animatedAllRows),
    [animatedAllRows]
  );
  const hasAnnouncementRows = animatedAnnouncementRows.length > 0;
  const virtualizedRows = animatedAllRows;
  const virtualizedAriaLabel = getVirtualizedAriaLabel({
    locale,
    isDirectMessage,
    isJoinedFilterActive: !isCollapsed && navigation.collection === "joined",
  });
  const headerPaddingClassName = "tw-px-4";
  const shouldShowBottomHeader = !hideHeaders && !isCollapsed;
  const virtualizedKey = getVirtualizedKey({
    isDirectMessage,
  });
  const sectionClassName = getSectionClassName(isCollapsed);
  const rowHeight = phoneRows
    ? PHONE_MESSAGE_ROW_HEIGHT
    : getBaseRowHeight(isCollapsed, isDirectMessage);
  const isMessageBasePath = basePath === "/messages";
  const getSidebarRowHeight = useCallback(
    (row: AnimatedSidebarWaveTreeRow) => {
      if (row.depth === 1 && row.animationState === "exiting") {
        return COLLAPSING_SUBWAVE_ROW_HEIGHT;
      }

      return row.depth === 1 ? SUBWAVE_ROW_HEIGHT : rowHeight;
    },
    [rowHeight]
  );
  const handleHighlyRatedPreviewHover = useCallback(
    (waveId: string) => {
      if (waveId === activeWaveId) {
        return;
      }

      onHover(waveId);
      prefetchWaveData(waveId);
    },
    [activeWaveId, onHover, prefetchWaveData]
  );
  const getHighlyRatedPreviewHref = useCallback(
    (wave: MinimalWave) => {
      if (isMessageBasePath && activeWaveId === wave.id) {
        return basePath;
      }

      return getWaveRoute({
        waveId: wave.id,
        extraParams:
          typeof wave.firstUnreadDropSerialNo === "number"
            ? { divider: String(wave.firstUnreadDropSerialNo) }
            : undefined,
        isDirectMessage: isMessageBasePath,
        isApp: false,
      });
    },
    [activeWaveId, basePath, isMessageBasePath]
  );
  const highlyRatedPreviewWaves = useMemo(
    () =>
      getHighlyRatedPreviewWaves({
        activeWaveLookupWaves: topLevelWaves,
        activeParentWaveId,
        activeWaveId,
        highlyRatedWaves,
      }),
    [activeParentWaveId, activeWaveId, highlyRatedWaves, topLevelWaves]
  );
  const highlyRatedPreviewItems = useMemo(
    () =>
      buildHighlyRatedWavePreviewItems({
        activeParentWaveId,
        activeWaveId,
        getHref: getHighlyRatedPreviewHref,
        handleHover: handleHighlyRatedPreviewHover,
        hasTouchScreen: isTouchDevice,
        isDirectMessage: isMessageBasePath,
        onOpen: expandParent,
        setActiveWave,
        waves: highlyRatedPreviewWaves,
      }),
    [
      activeParentWaveId,
      activeWaveId,
      expandParent,
      getHighlyRatedPreviewHref,
      handleHighlyRatedPreviewHover,
      highlyRatedPreviewWaves,
      isMessageBasePath,
      isTouchDevice,
      setActiveWave,
    ]
  );

  const virtual = useVirtualizedWaves<AnimatedSidebarWaveTreeRow>({
    items: isPinnedCollection ? [] : virtualizedRows,
    key: virtualizedKey,
    scrollContainerRef: scrollContainerRef ?? listContainerRef,
    listContainerRef,
    rowHeight: getSidebarRowHeight,
    overscan: 5,
  });
  const announcementRevealRows = useMemo(
    () => [animatedAnnouncementRows],
    [animatedAnnouncementRows]
  );
  useRevealActiveSidebarWave({
    preserveScrollOnInteraction: !isDirectMessage,
    // Animated rows settle one render after their source list.
    isLoading:
      isLoading ||
      streamWaves.isPinnedWavesLoading === true ||
      allRows.length !== virtualizedRows.length ||
      allRows.some((row, index) => row.key !== virtualizedRows[index]?.key),
    activeParentWaveId: effectiveActiveParentWaveId,
    activeWaveId: navigation.searching ? null : activeWaveId,
    // Restoring the account is not a user filter change.
    filterKey: isDirectMessage ? navigation.scrollKey : navigation.viewKey,
    scrollContainerRef: scrollContainerRef ?? listContainerRef,
    scrollToVirtualIndex: virtual.scrollToIndex,
    staticRows: announcementRevealRows,
    virtualRows: isPinnedCollection ? [] : virtualizedRows,
    fixedRows: isPinnedCollection ? virtualizedRows : [],
  });

  const renderWaveRow = (
    row: AnimatedSidebarWaveTreeRow,
    showPin: boolean,
    parentsWithVisibleSubwaves: ReadonlySet<string>,
    isAnnouncement = false
  ) => {
    const showConnectedSubwaves = parentsWithVisibleSubwaves.has(row.wave.id);

    return (
      <WebBrainLeftSidebarWave
        scoreDetailsDisabled={navigation.searchOpen}
        isAnnouncement={isAnnouncement}
        wave={row.wave}
        onHover={onHover}
        showPin={showPin && row.depth === 0}
        basePath={basePath}
        collapsed={isCollapsed}
        phoneMessageRow={phoneRows}
        depth={row.depth}
        canExpand={row.canExpand && !isCollapsed}
        hasUnreadSubwaves={row.hasUnreadSubwaves && !row.isExpanded}
        subwavesExpanded={row.isExpanded}
        subwavesLoading={row.isLoadingSubwaves}
        unreadSubwaveDropsCount={row.unreadSubwaveDropsCount}
        isLastSubwave={row.isLastSubwave}
        showSubwaveConnector={
          row.depth === 0 && showConnectedSubwaves && !isCollapsed
        }
        onExpandSubwaves={row.canExpand ? expandParent : undefined}
        onPrefetchSubwaves={streamWaves.prefetchSubwavesForParent}
        onToggleSubwaves={
          row.canExpand && !isCollapsed ? toggleParent : undefined
        }
      />
    );
  };

  const pinnedList = usePinnedSidebarList(
    isPinnedCollection,
    navigation.scrollKey,
    {
      listRef: listContainerRef,
      rows: virtualizedRows,
      getRowHeight: getSidebarRowHeight,
      renderRow: (row) =>
        renderWaveRow(row, !hidePin, virtualizedParentsWithVisibleSubwaves),
    }
  );

  return (
    <>
      <div className="tw-flex tw-flex-col">
        {!hideHeaders && (
          <WebWavesListHeader
            basePath={basePath}
            showProfileFeedShortcut={shouldShowProfileFeedShortcut}
            headerPaddingClassName={headerPaddingClassName}
            isCollapsed={isCollapsed}
            onCreateWave={openWave}
            showCreateWaveButton={showCreateWaveButton}
          />
        )}
        {shouldShowProfileFeedShortcut && isCollapsed && (
          <WebProfileFeedShortcut
            basePath={basePath}
            isCollapsed={isCollapsed}
          />
        )}

        <div>
          {!isDirectMessage &&
            !hideHeaders &&
            !isCollapsed &&
            !hasAnnouncementRows &&
            streamWaves.isAnnouncementsLoading && (
              <SidebarAnnouncementSkeleton />
            )}
          {hasAnnouncementRows && (
            <SidebarWaveRowsSection
              ariaLabel={t(locale, "waves.sidebar.announcementWavesAriaLabel")}
              className={sectionClassName}
              getRowHeight={getSidebarRowHeight}
              isRowVisible={(row) =>
                isVisibleSectionRow({ row, sectionName: "announcement" })
              }
              renderRow={(row) =>
                renderWaveRow(
                  row,
                  !hidePin && !isCollapsed && row.wave.isPinned,
                  announcementParentsWithVisibleSubwaves,
                  true
                )
              }
              rows={animatedAnnouncementRows}
              transitionClassName="tw-w-full"
            />
          )}
          {(hasAnnouncementRows ||
            (!isDirectMessage &&
              !isCollapsed &&
              streamWaves.isAnnouncementsLoading)) &&
            !hideHeaders &&
            shouldShowBottomHeader && (
              <div className="tw-mb-1 tw-mt-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-700" />
            )}

          {!isDirectMessage && !hideHeaders && !isCollapsed && (
            <SidebarDiscovery
              scoreDetailsDisabled={navigation.searchOpen}
              previewItems={highlyRatedPreviewItems}
              recommendationsStatus={
                streamWaves.recommendationsStatus ?? "pending"
              }
              onRetryRecommendations={streamWaves.retryRecommendations}
              isTouchPreview={isTouchDevice}
            />
          )}
          {!isDirectMessage && !hideToggle && !isCollapsed && (
            <SidebarWaveNavigationControls
              navigation={navigation}
              isCollectionLoading={loadingEmptyCollection}
            />
          )}
          {announceListLoading && !hasNavigationStatus && (
            <output className="tw-sr-only">
              {t(locale, "waves.discovery.loading")}
            </output>
          )}
          {navigation.searching && !isCollapsed ? (
            <SidebarWaveSearchResults navigation={navigation} />
          ) : (
            <>
              {pinnedList}
              {!pinnedList && virtualizedRows.length > 0 && (
                <section
                  ref={listContainerRef}
                  style={{
                    height: virtual.totalHeight,
                    position: "relative",
                  }}
                  aria-label={virtualizedAriaLabel}
                >
                  {virtual.virtualItems.map((v: VirtualItem) => {
                    if (v.index === virtualizedRows.length) {
                      return (
                        <div
                          key="sentinel"
                          ref={sentinelRef}
                          style={{
                            position: "absolute",
                            width: "100%",
                            top: v.start,
                            height: v.size,
                          }}
                        />
                      );
                    }
                    const row = virtualizedRows[v.index];
                    if (!row || !isValidSidebarWave(row.wave)) {
                      console.warn(
                        "Invalid wave object at index",
                        v.index,
                        row?.wave
                      );
                      return null;
                    }
                    return (
                      <SidebarWaveTreeRowTransition
                        key={row.key}
                        row={row}
                        rowHeight={getSidebarRowHeight(row)}
                        style={{
                          position: "absolute",
                          width: "100%",
                          top: v.start,
                          height: v.size,
                        }}
                      >
                        {renderWaveRow(
                          row,
                          !hidePin && !isCollapsed,
                          virtualizedParentsWithVisibleSubwaves
                        )}
                      </SidebarWaveTreeRowTransition>
                    );
                  })}
                </section>
              )}
              {!pinnedList && virtualizedRows.length === 0 && (
                <div
                  ref={listContainerRef}
                  style={{ minHeight: EMPTY_WAVES_PLACEHOLDER_HEIGHT }}
                >
                  {!isDirectMessage && !collectionLoading && (
                    <output className="tw-block tw-px-4 tw-py-3 tw-text-sm tw-text-iron-400">
                      {t(locale, "waves.sidebar.collectionEmpty")}
                    </output>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {!isTouchDevice && (
        <>
          <BodyPortalTooltip
            id="create-wave-tooltip"
            place="bottom"
            offset={8}
            opacity={1}
            style={TOOLTIP_STYLES}
          />
          {shouldShowProfileFeedShortcut && (
            <BodyPortalTooltip
              id={PROFILE_FEED_TOOLTIP_ID}
              place={isCollapsed ? "right" : "bottom"}
              offset={8}
              opacity={1}
              style={TOOLTIP_STYLES}
            />
          )}
        </>
      )}
    </>
  );
};

WebUnifiedWavesListWaves.displayName = "WebUnifiedWavesListWaves";
export default WebUnifiedWavesListWaves;
