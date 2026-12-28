"use client";

import "@/i18n/namespaces/wave-stream-controls";
import React, { useCallback } from "react";
import CommonDropdown from "@/components/utils/select/dropdown/CommonDropdown";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import Drop, { DropLocation } from "@/components/waves/drops/Drop";
import { WaveLeaderboardLoading } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoading";
import { WaveLeaderboardLoadingBar } from "@/components/waves/leaderboard/drops/WaveLeaderboardLoadingBar";
import { ApiPageSortDirection } from "@/generated/models/ApiPageSortDirection";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useIntersectionObserver } from "@/hooks/useIntersectionObserver";
import useLocalPreference from "@/hooks/useLocalPreference";
import { useWavePollDrops } from "@/hooks/useWavePollDrops";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWaveMovedToChain } from "@/hooks/useWavesMovePhase";
import { isChainPollsEnabled } from "@/lib/chain-waves/config";
import { t, type MessageKey } from "@/i18n/messages";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import type {
  WavePollsSort as WavePollsApiSort,
  WavePollsState,
} from "@/services/api/wave-drops-v2-api";
import { useApprovalWaveStatus } from "@/hooks/waves/useApprovalWaveStatus";
import { useLayout } from "./layout/LayoutContext";
import Button from "@/components/utils/button/Button";
import {
  CONNECTED_TAB_LIST_CLASSES,
  getConnectedTabButtonClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";
import { getDropdownMenuMetrics } from "@/components/utils/select/dropdown/dropdownTriggerStyles";

interface MyStreamWavePollsProps {
  readonly wave: ApiWave;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

type WavePollsStateFilter = "ALL" | "OPEN" | "CLOSED";
type WavePollsSortOption =
  | "NEWEST"
  | "OLDEST"
  | "CLOSING_SOON"
  | "CLOSING_LATEST";

interface WavePollsStateFilterItem {
  readonly labelKey: MessageKey;
  readonly value: WavePollsStateFilter;
  readonly apiState?: WavePollsState | undefined;
  readonly emptyLabelKey: MessageKey;
}

interface WavePollsSortItem extends Omit<
  CommonSelectItem<WavePollsSortOption>,
  "label"
> {
  readonly labelKey: MessageKey;
  readonly sortDirection: ApiPageSortDirection;
  readonly sort: WavePollsApiSort;
}

const DEFAULT_STATE_FILTER_ITEM: WavePollsStateFilterItem = {
  labelKey: "waveStreamControls.pollFilterAll",
  value: "ALL",
  emptyLabelKey: "waveStreamControls.pollEmptyAll",
};

const STATE_FILTER_ITEMS: readonly WavePollsStateFilterItem[] = [
  DEFAULT_STATE_FILTER_ITEM,
  {
    labelKey: "waveStreamControls.pollFilterOpen",
    value: "OPEN",
    apiState: "OPEN",
    emptyLabelKey: "waveStreamControls.pollEmptyOpen",
  },
  {
    labelKey: "waveStreamControls.pollFilterClosed",
    value: "CLOSED",
    apiState: "CLOSED",
    emptyLabelKey: "waveStreamControls.pollEmptyClosed",
  },
];

const DEFAULT_SORT_ITEM: WavePollsSortItem = {
  key: "newest",
  labelKey: "waveStreamControls.pollSortNewest",
  value: "NEWEST",
  sortDirection: ApiPageSortDirection.Desc,
  sort: "created_at",
};

const SORT_ITEMS: readonly WavePollsSortItem[] = [
  DEFAULT_SORT_ITEM,
  {
    key: "oldest",
    labelKey: "waveStreamControls.pollSortOldest",
    value: "OLDEST",
    sortDirection: ApiPageSortDirection.Asc,
    sort: "created_at",
  },
  {
    key: "closing-soon",
    labelKey: "waveStreamControls.pollSortClosingSoon",
    value: "CLOSING_SOON",
    sortDirection: ApiPageSortDirection.Asc,
    sort: "closing_time",
  },
  {
    key: "closing-latest",
    labelKey: "waveStreamControls.pollSortClosingLatest",
    value: "CLOSING_LATEST",
    sortDirection: ApiPageSortDirection.Desc,
    sort: "closing_time",
  },
];

const hasOptionValue = <T extends string>(
  items: readonly { readonly value: T }[],
  value: unknown
): value is T =>
  typeof value === "string" && items.some((item) => item.value === value);

const isWavePollsStateFilter = (
  value: unknown
): value is WavePollsStateFilter => hasOptionValue(STATE_FILTER_ITEMS, value);

const isWavePollsSort = (value: unknown): value is WavePollsSortOption =>
  hasOptionValue(SORT_ITEMS, value);

const getStateFilterItem = (
  value: WavePollsStateFilter
): WavePollsStateFilterItem =>
  STATE_FILTER_ITEMS.find((item) => item.value === value) ??
  DEFAULT_STATE_FILTER_ITEM;

const getSortItem = (value: WavePollsSortOption): WavePollsSortItem =>
  SORT_ITEMS.find((item) => item.value === value) ?? DEFAULT_SORT_ITEM;

const noop = () => {};

const MyStreamWavePolls: React.FC<MyStreamWavePollsProps> = ({
  wave,
  onDropClick,
}) => {
  const { leaderboardViewStyle } = useLayout();
  const isPhone = useIsMobileLayoutViewport();
  const locale = useBrowserLocale();
  // Until new polls open on the 6529 Network, the tab says those made
  // there don't show here.
  const chainPollsHidden = useWaveMovedToChain(wave) && !isChainPollsEnabled();
  const [stateFilter, setStateFilter] =
    useLocalPreference<WavePollsStateFilter>(
      `wavePollState_${wave.id}`,
      "ALL",
      isWavePollsStateFilter
    );
  const [sort, setSort] = useLocalPreference<WavePollsSortOption>(
    `wavePollSort_${wave.id}`,
    "NEWEST",
    isWavePollsSort
  );
  const { winningThreshold, winningThresholdMinDurationMs } =
    useApprovalWaveStatus({ wave });
  const stateFilterItem = getStateFilterItem(stateFilter);
  const sortItem = getSortItem(sort);
  const {
    drops,
    fetchNextPage,
    hasNextPage,
    isError,
    isFetching,
    isFetchingNextPage,
    refetch,
  } = useWavePollDrops({
    wave,
    state: stateFilterItem.apiState,
    sortDirection: sortItem.sortDirection,
    sort: sortItem.sort,
  });

  const handleRetry = useCallback(() => {
    refetch().catch(() => undefined);
  }, [refetch]);

  const handleIntersection = useCallback(
    (isIntersecting: boolean) => {
      if (!isIntersecting || !hasNextPage || isFetching || isFetchingNextPage) {
        return;
      }

      fetchNextPage().catch(() => undefined);
    },
    [fetchNextPage, hasNextPage, isFetching, isFetchingNextPage]
  );
  const intersectionElementRef = useIntersectionObserver(handleIntersection);

  let content: React.ReactNode;
  if (isError && drops.length === 0) {
    content = (
      <div className="tw-mt-10 tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center">
        <p className="tw-mb-0 tw-text-sm tw-text-iron-300">
          {t(locale, "waves.streamControls.polls.loadError")}
        </p>
        <Button onClick={handleRetry} variant="tertiary" size="sm">
          {t(locale, "common.tryAgain")}
        </Button>
      </div>
    );
  } else if (isFetching && drops.length === 0) {
    content = <WaveLeaderboardLoading />;
  } else if (drops.length === 0) {
    content = (
      <div className="tw-mt-10">
        <p className="tw-text-center tw-text-sm tw-text-iron-500">
          {t(locale, stateFilterItem.emptyLabelKey)}
        </p>
      </div>
    );
  } else {
    content = (
      <div className="tw-mt-4 tw-space-y-2">
        {drops.map((drop) => (
          <Drop
            key={drop.stableKey}
            drop={drop}
            previousDrop={null}
            nextDrop={null}
            showWaveInfo={false}
            activeDrop={null}
            showReplyAndQuote={false}
            location={DropLocation.WAVE}
            dropViewDropId={null}
            onReply={noop}
            onReplyClick={noop}
            onQuoteClick={noop}
            onDropContentClick={onDropClick}
            winningThreshold={winningThreshold}
            winningThresholdMinDurationMs={winningThresholdMinDurationMs}
          />
        ))}
        {isFetchingNextPage && <WaveLeaderboardLoadingBar />}
        <div ref={intersectionElementRef}></div>
      </div>
    );
  }

  return (
    <div
      className="tw-space-y-4 tw-overflow-y-auto tw-px-2 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 hover:tw-scrollbar-thumb-iron-300 sm:tw-px-4 lg:tw-space-y-6"
      style={leaderboardViewStyle}
    >
      <div className="tw-sticky tw-top-0 tw-z-30 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-bg-black tw-py-4">
        <div
          role="tablist"
          aria-label={t(locale, "waves.streamControls.poll.stateLabel")}
          className={`tw-inline-flex tw-w-fit tw-flex-none tw-items-center [&_[role=tab]]:tw-text-meta ${CONNECTED_TAB_LIST_CLASSES}`}
        >
          {STATE_FILTER_ITEMS.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-label={t(locale, item.labelKey)}
              aria-selected={stateFilter === item.value}
              tabIndex={stateFilter === item.value ? 0 : -1}
              className={getConnectedTabButtonClasses({
                isActive: stateFilter === item.value,
                size: isPhone ? "sm" : "md",
              })}
              onClick={() => setStateFilter(item.value)}
            >
              {t(locale, item.labelKey)}
            </button>
          ))}
        </div>
        <div className="tw-w-44 tw-min-w-0">
          <CommonDropdown<WavePollsSortOption>
            items={SORT_ITEMS.map(({ labelKey, ...option }) => ({
              ...option,
              label: t(locale, labelKey),
            }))}
            activeItem={sort}
            filterLabel={t(locale, "waveStreamControls.sort")}
            setSelected={setSort}
            variant={isPhone ? "compact" : "regular"}
            size={isPhone ? undefined : "sm"}
            metrics={{
              ...getDropdownMenuMetrics(
                isPhone ? "compact" : "regular",
                isPhone ? undefined : "sm"
              ),
              text: "meta",
            }}
            showFilterLabel={true}
          />
        </div>
      </div>

      {chainPollsHidden && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">
          {t(locale, "wavesMove.chainPolls")}
        </p>
      )}
      {content}
    </div>
  );
};

export default MyStreamWavePolls;
