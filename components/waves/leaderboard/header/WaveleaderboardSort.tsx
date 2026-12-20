"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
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

type SortItem = CommonSelectItem<WaveDropsLeaderboardSort>;

const sortItem = (
  value: WaveDropsLeaderboardSort,
  label: string
): SortItem => ({ key: value, value, label });

const buildSortItems = ({
  locale,
  isApproveWave,
  isCurationWave,
  includeTimedSort,
}: {
  readonly locale: MessageLocale;
  readonly isApproveWave: boolean;
  readonly isCurationWave: boolean;
  readonly includeTimedSort: boolean;
}): readonly SortItem[] => {
  const items = [
    sortItem(
      WaveDropsLeaderboardSort.RANK,
      isApproveWave
        ? t(locale, "waves.resultsPanel.leaderboard.closestToApproval")
        : t(locale, "waves.resultsPanel.leaderboard.currentVote")
    ),
  ];

  if (includeTimedSort) {
    items.push(
      isApproveWave
        ? sortItem(
            WaveDropsLeaderboardSort.REALTIME_VOTE,
            t(locale, "waves.resultsPanel.leaderboard.votesGivenNow")
          )
        : sortItem(
            WaveDropsLeaderboardSort.RATING_PREDICTION,
            t(locale, "waves.resultsPanel.leaderboard.projectedVote")
          )
    );
  }

  items.push(
    sortItem(
      WaveDropsLeaderboardSort.TREND,
      t(locale, "waves.discovery.sort.hot")
    ),
    sortItem(
      WaveDropsLeaderboardSort.CREATED_AT,
      t(locale, "waves.discovery.sort.newest")
    )
  );
  if (isCurationWave) {
    items.push(
      sortItem(
        WaveDropsLeaderboardSort.PRICE,
        t(locale, "marketDepth.table.price")
      )
    );
  }
  return items;
};

const hasWaveLeaderboardTimeLock = (
  timeLockMs: unknown
): timeLockMs is number =>
  typeof timeLockMs === "number" && Number.isFinite(timeLockMs);

export const getWaveLeaderboardSortItems = ({
  isApproveWave,
  isCurationWave,
  timeLockMs,
  locale = DEFAULT_LOCALE,
}: {
  readonly isApproveWave: boolean;
  readonly isCurationWave: boolean;
  readonly timeLockMs: unknown;
  readonly locale?: MessageLocale;
}): readonly SortItem[] =>
  buildSortItems({
    locale,
    isApproveWave,
    isCurationWave,
    includeTimedSort: hasWaveLeaderboardTimeLock(timeLockMs),
  });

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
  items: providedItems,
  telemetryScope,
}) => {
  const locale = useBrowserLocale();
  const items =
    providedItems ??
    buildSortItems({
      locale,
      isApproveWave: false,
      isCurationWave: false,
      includeTimedSort: true,
    });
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
