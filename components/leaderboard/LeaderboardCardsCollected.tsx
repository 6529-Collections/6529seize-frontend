"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import type { MemeSeason } from "@/entities/ISeason";
import { SortDirection } from "@/entities/ISort";
import { ApiConsolidatedTdhView } from "@/generated/models/ApiConsolidatedTdhView";
import { numberWithCommas } from "@/helpers/Helpers";
import clsx from "clsx";
import { useState } from "react";
import type { Collector, Content } from "./Leaderboard";
import styles from "./Leaderboard.module.css";
import type { LeaderboardMetrics } from "./leaderboard_helpers";
import {
  formatPercentageFromCounts,
  LeaderboardCardsCollectedSort,
  useFetchLeaderboard,
} from "./leaderboard_helpers";
import { LeaderboardCollector } from "./LeaderboardCollector";
import LeaderboardFooter from "./LeaderboardDownload";
import LeaderboardSort from "./LeaderboardSort";
import LeaderboardTableScrollShell from "./LeaderboardTableScrollShell";
import {
  LEADERBOARD_BODY_CELL_CLASS_NAME as BODY_CELL_CLASS_NAME,
  LEADERBOARD_HEADER_CELL_CLASS_NAME as HEADER_CELL_CLASS_NAME,
  LEADERBOARD_HEADER_CONTENT_CLASS_NAME as HEADER_CONTENT_CLASS_NAME,
  LEADERBOARD_ROW_CLASS_NAME as ROW_CLASS_NAME,
  LEADERBOARD_TABLE_CLASS_NAME as TABLE_CLASS_NAME,
} from "./leaderboardTableStyles";

const PAGE_SIZE = 50;
const RANK_CELL_CLASS_NAME =
  "tw-w-[4%] tw-text-center tw-font-semibold tw-tabular-nums";
const COLLECTOR_CELL_CLASS_NAME = "tw-max-w-0 tw-w-[28%] tw-text-left";
const METRIC_CELL_CLASS_NAME = "tw-w-[9.7143%] tw-text-center tw-tabular-nums";

function getLeaderboardRowKey(lead: LeaderboardMetrics) {
  return (
    lead.consolidation_key ??
    lead.primary_wallet ??
    lead.handle ??
    lead.consolidation_display ??
    [
      lead.level,
      lead.balance,
      lead.unique_memes,
      lead.memes_cards_sets,
      lead.tdh,
      lead.day_change,
    ].join("-")
  );
}

interface Props {
  block: number | undefined;
  content: Content;
  collector: Collector;
  selectedSeason: number;
  searchWallets: string[];
  tdhView: ApiConsolidatedTdhView;
  globalTdhRateChange?: number | undefined;
  seasons: MemeSeason[];
  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;
}

export default function LeaderboardCardsCollectedComponent(
  props: Readonly<Props>
) {
  const locale = useBrowserLocale();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{
    sort: LeaderboardCardsCollectedSort;
    sort_direction: SortDirection;
  }>({
    sort: LeaderboardCardsCollectedSort.Level,
    sort_direction: SortDirection.DESC,
  });

  const { myFetchUrl, totalResults, leaderboard } =
    useFetchLeaderboard<LeaderboardMetrics>(
      "tdh/consolidated_metrics",
      page,
      sort,
      {
        searchWallets: props.searchWallets,
        content: props.content,
        collector: props.collector,
        selectedSeason: props.selectedSeason,
        tdhView: props.tdhView,
        useGeneratedFilterValues: true,
      },
      props.setIsLoading
    );

  function getTDHChange(lead: LeaderboardMetrics) {
    if (!lead.tdh) {
      return "";
    }

    const tdhChange = ((lead.day_change ?? 0) / lead.tdh) * 100;
    return ` (${tdhChange.toFixed(2)}%)`;
  }

  function calculateTdhVsCommunity(lead: LeaderboardMetrics) {
    if (!props.globalTdhRateChange || !lead.day_change || !lead.tdh) {
      return "-";
    }
    const tdhChange = (lead.day_change / lead.tdh) * 100;
    return `${Math.abs(tdhChange / props.globalTdhRateChange).toFixed(2)}x`;
  }

  if (!leaderboard) {
    return <></>;
  }

  if (leaderboard.length === 0 && !props.isLoading) {
    return (
      <div className={styles["leaderboardEmpty"]}>
        {t(locale, "networkBrowse.leaderboard.noResults")}
      </div>
    );
  }

  return (
    <>
      <LeaderboardTableScrollShell>
        <table
          className={clsx(TABLE_CLASS_NAME, styles["cardsCollectedTable"])}
        >
          <thead>
            <tr>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, RANK_CELL_CLASS_NAME)}
              >
                {t(locale, "theMemes.detail.collectors.rank")}
              </th>
              <th
                className={clsx(
                  HEADER_CELL_CLASS_NAME,
                  COLLECTOR_CELL_CLASS_NAME
                )}
              >
                <span>{t(locale, "theMemes.detail.collectors.collector")}</span>
                <span className={styles["totalResults"]}>
                  {props.isLoading && totalResults === 0
                    ? "..."
                    : `x${totalResults.toLocaleString()}`}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  Level&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.Level}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  Cards Collected&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.Balance}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  Unique Memes&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.UniqueMemes}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  Sets&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.MemesCardsSets}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  TDH&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.Tdh}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  Daily Change&nbsp;
                  <LeaderboardSort
                    sort_option={LeaderboardCardsCollectedSort.DayChange}
                    sort={sort}
                    setSort={setSort}
                  />
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  vs Network&nbsp;
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.map((lead: LeaderboardMetrics, index) => {
              return (
                <tr className={ROW_CLASS_NAME} key={getLeaderboardRowKey(lead)}>
                  <td
                    className={clsx(BODY_CELL_CLASS_NAME, RANK_CELL_CLASS_NAME)}
                  >
                    {numberWithCommas(index + 1 + (page - 1) * PAGE_SIZE)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      COLLECTOR_CELL_CLASS_NAME
                    )}
                  >
                    <LeaderboardCollector
                      handle={lead.handle ?? ""}
                      consolidationKey={lead.consolidation_key ?? ""}
                      consolidationDisplay={lead.consolidation_display ?? ""}
                      pfp={lead.pfp_url ?? ""}
                      level={lead.level ?? 0}
                    />
                  </td>

                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {lead.level ?? 0}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {numberWithCommas(lead.balance ?? 0)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {lead.unique_memes
                      ? numberWithCommas(lead.unique_memes)
                      : 0}{" "}
                    / {numberWithCommas(lead.unique_memes_total ?? 0)} (
                    {formatPercentageFromCounts(
                      lead.unique_memes ?? 0,
                      lead.unique_memes_total ?? 0
                    )}
                    )
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {numberWithCommas(lead.memes_cards_sets ?? 0)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {numberWithCommas(Math.round(lead.tdh ?? 0))}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {!lead.day_change ? (
                      "-"
                    ) : (
                      <>
                        {lead.day_change > 0 ? `+` : ``}
                        {numberWithCommas(lead.day_change)}
                        {lead.day_change != 0 && (
                          <span className={styles["tdhBoost"]}>
                            {getTDHChange(lead)}
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {!lead.day_change
                      ? "-"
                      : `${calculateTdhVsCommunity(lead)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </LeaderboardTableScrollShell>
      <LeaderboardFooter
        url={myFetchUrl}
        totalResults={totalResults}
        page={page}
        pageSize={PAGE_SIZE}
        setPage={setPage}
        block={props.block}
      />
    </>
  );
}
