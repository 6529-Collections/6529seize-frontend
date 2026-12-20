"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonDropdown from "@/components/utils/select/dropdown/CommonDropdown";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import React from "react";
import { useWaveFeatureUsage } from "@/hooks/useWaveFeatureUsage";
import { waveFeatureAttributes } from "@/services/analytics/waveFeatureUsage";
import { getDropdownMenuMetrics } from "@/components/utils/select/dropdown/dropdownTriggerStyles";

import {
  CONNECTED_TAB_LIST_CLASSES,
  getConnectedTabButtonClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";

interface WaveleaderboardSortProps {
  readonly isMainStage?: boolean;
  readonly sort: WaveDropsLeaderboardSort;
  readonly onSortChange: (sort: WaveDropsLeaderboardSort) => void;
  readonly mode?: WaveleaderboardSortMode;
  readonly telemetryScope?: string | undefined;
  readonly items?:
    | readonly CommonSelectItem<WaveDropsLeaderboardSort>[]
    | undefined;
}

type WaveleaderboardSortMode = "tabs" | "dropdown";

const WAVE_LEADERBOARD_SORT_ITEMS: readonly CommonSelectItem<WaveDropsLeaderboardSort>[] =
  [
    {
      key: WaveDropsLeaderboardSort.RANK,
      label: "Current Vote",
      value: WaveDropsLeaderboardSort.RANK,
    },
    {
      key: WaveDropsLeaderboardSort.RATING_PREDICTION,
      label: "Projected Vote",
      value: WaveDropsLeaderboardSort.RATING_PREDICTION,
    },
    {
      key: WaveDropsLeaderboardSort.TREND,
      label: "Hot",
      value: WaveDropsLeaderboardSort.TREND,
    },
    {
      key: WaveDropsLeaderboardSort.CREATED_AT,
      label: "Newest",
      value: WaveDropsLeaderboardSort.CREATED_AT,
    },
  ];

const WAVE_LEADERBOARD_APPROVE_SORT_ITEMS: readonly CommonSelectItem<WaveDropsLeaderboardSort>[] =
  [
    {
      key: WaveDropsLeaderboardSort.RANK,
      label: "Closest to approval",
      value: WaveDropsLeaderboardSort.RANK,
    },
    {
      key: WaveDropsLeaderboardSort.REALTIME_VOTE,
      label: "Votes Given Now",
      value: WaveDropsLeaderboardSort.REALTIME_VOTE,
    },
    {
      key: WaveDropsLeaderboardSort.TREND,
      label: "Hot",
      value: WaveDropsLeaderboardSort.TREND,
    },
    {
      key: WaveDropsLeaderboardSort.CREATED_AT,
      label: "Newest",
      value: WaveDropsLeaderboardSort.CREATED_AT,
    },
  ];

const WAVE_LEADERBOARD_CURATION_SORT_ITEMS: readonly CommonSelectItem<WaveDropsLeaderboardSort>[] =
  [
    ...WAVE_LEADERBOARD_SORT_ITEMS,
    {
      key: WaveDropsLeaderboardSort.PRICE,
      label: "Price",
      value: WaveDropsLeaderboardSort.PRICE,
    },
  ];

const WAVE_LEADERBOARD_APPROVE_CURATION_SORT_ITEMS: readonly CommonSelectItem<WaveDropsLeaderboardSort>[] =
  [
    ...WAVE_LEADERBOARD_APPROVE_SORT_ITEMS,
    {
      key: WaveDropsLeaderboardSort.PRICE,
      label: "Price",
      value: WaveDropsLeaderboardSort.PRICE,
    },
  ];

const hasWaveLeaderboardTimeLock = (
  timeLockMs: unknown
): timeLockMs is number =>
  typeof timeLockMs === "number" && Number.isFinite(timeLockMs);

const removeRatingPredictionSort = (
  items: readonly CommonSelectItem<WaveDropsLeaderboardSort>[]
): readonly CommonSelectItem<WaveDropsLeaderboardSort>[] =>
  items.filter(
    (item) =>
      item.value !== WaveDropsLeaderboardSort.RATING_PREDICTION &&
      item.value !== WaveDropsLeaderboardSort.REALTIME_VOTE
  );

export const getWaveLeaderboardSortItems = ({
  isApproveWave,
  isCurationWave,
  timeLockMs,
}: {
  readonly isApproveWave: boolean;
  readonly isCurationWave: boolean;
  readonly timeLockMs: unknown;
}): readonly CommonSelectItem<WaveDropsLeaderboardSort>[] => {
  let items: readonly CommonSelectItem<WaveDropsLeaderboardSort>[];

  if (isCurationWave) {
    items = isApproveWave
      ? WAVE_LEADERBOARD_APPROVE_CURATION_SORT_ITEMS
      : WAVE_LEADERBOARD_CURATION_SORT_ITEMS;
  } else if (isApproveWave) {
    items = WAVE_LEADERBOARD_APPROVE_SORT_ITEMS;
  } else {
    items = WAVE_LEADERBOARD_SORT_ITEMS;
  }

  if (hasWaveLeaderboardTimeLock(timeLockMs)) {
    return items;
  }

  return removeRatingPredictionSort(items);
};

export const normalizeWaveLeaderboardSort = ({
  isApproveWave,
  sort,
  timeLockMs,
}: {
  readonly isApproveWave: boolean;
  readonly sort: WaveDropsLeaderboardSort;
  readonly timeLockMs: unknown;
}): WaveDropsLeaderboardSort => {
  if (
    isApproveWave &&
    sort === WaveDropsLeaderboardSort.RATING_PREDICTION &&
    hasWaveLeaderboardTimeLock(timeLockMs)
  ) {
    return WaveDropsLeaderboardSort.REALTIME_VOTE;
  }

  if (
    !isApproveWave &&
    sort === WaveDropsLeaderboardSort.REALTIME_VOTE &&
    hasWaveLeaderboardTimeLock(timeLockMs)
  ) {
    return WaveDropsLeaderboardSort.RATING_PREDICTION;
  }

  if (
    (sort === WaveDropsLeaderboardSort.RATING_PREDICTION ||
      sort === WaveDropsLeaderboardSort.REALTIME_VOTE) &&
    !hasWaveLeaderboardTimeLock(timeLockMs)
  ) {
    return WaveDropsLeaderboardSort.RANK;
  }

  return sort;
};

export const WaveleaderboardSort: React.FC<WaveleaderboardSortProps> = ({
  sort,
  onSortChange,
  mode = "dropdown",
  isMainStage = false,
  items = WAVE_LEADERBOARD_SORT_ITEMS,
  telemetryScope,
}) => {
  const locale = useBrowserLocale();
  const placement =
    mode === "tabs" ? "leaderboard_tabs" : "leaderboard_dropdown";
  const { ref: featureUsageRef, activate } = useWaveFeatureUsage(
    placement,
    telemetryScope,
    telemetryScope !== undefined
  );

  if (mode === "tabs") {
    return (
      <div
        role="tablist"
        ref={featureUsageRef}
        aria-label={t(locale, "waves.resultsPanel.leaderboard.sortOptions")}
        className={`tw-box-border tw-flex tw-h-[38px] tw-flex-shrink-0 tw-items-center [&_[role=tab]]:tw-text-meta ${CONNECTED_TAB_LIST_CLASSES} ${isMainStage ? "" : "tw-backdrop-blur"}`}
      >
        {items.map((item) => (
          <button
            key={item.key}
            {...waveFeatureAttributes(
              "leaderboard_sort",
              item.value.toLowerCase()
            )}
            type="button"
            role="tab"
            aria-label={item.label}
            aria-selected={sort === item.value}
            tabIndex={sort === item.value ? 0 : -1}
            className={getConnectedTabButtonClasses({
              isActive: sort === item.value,
              size: isMainStage ? "sm" : "xs",
            })}
            onClick={() => onSortChange(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={featureUsageRef}
      className={`tw-min-w-0 tw-flex-shrink-0 ${isMainStage ? "" : "md:[&_button[aria-haspopup]]:tw-h-8"}`}
    >
      <CommonDropdown<WaveDropsLeaderboardSort>
        items={items}
        activeItem={sort}
        filterLabel={t(locale, "waveResultsPanel.sort")}
        setSelected={onSortChange}
        onItemSelection={(value, element, isTrusted) => {
          activate(
            {
              feature: "leaderboard_sort",
              value: value.toLowerCase(),
              placement,
              selected: sort === value,
            },
            element,
            isTrusted
          );
        }}
        variant="compact"
        metrics={{
          ...getDropdownMenuMetrics("compact"),
          ...(isMainStage ? {} : { height: 36 }),
          text: "meta",
        }}
        presentation="toolbar"
        showFilterLabel={false}
        buttonDataAttributes={waveFeatureAttributes("leaderboard_sort", "menu")}
      />
    </div>
  );
};
