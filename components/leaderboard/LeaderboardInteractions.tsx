"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import clsx from "clsx";
import { useState } from "react";
import styles from "./Leaderboard.module.css";
import { formatInteger, formatNumber } from "@/i18n/format";
import { SortDirection } from "@/entities/ISort";
import { LeaderboardCollector } from "./LeaderboardCollector";
import type { MemeSeason } from "@/entities/ISeason";
import type { Collector, Content } from "./Leaderboard";
import LeaderboardSort from "./LeaderboardSort";
import type { LeaderboardInteractions } from "./leaderboard_helpers";
import {
  LEADERBOARD_PAGE_SIZE,
  LeaderboardInteractionsSort,
  useFetchLeaderboard,
  useLeaderboardPage,
} from "./leaderboard_helpers";
import LeaderboardFooter from "./LeaderboardDownload";
import LeaderboardTableScrollShell from "./LeaderboardTableScrollShell";
import {
  LEADERBOARD_BODY_CELL_CLASS_NAME as BODY_CELL_CLASS_NAME,
  LEADERBOARD_HEADER_CELL_CLASS_NAME as HEADER_CELL_CLASS_NAME,
  LEADERBOARD_HEADER_CONTENT_CLASS_NAME as HEADER_CONTENT_CLASS_NAME,
  LEADERBOARD_ROW_CLASS_NAME as ROW_CLASS_NAME,
  LEADERBOARD_TABLE_CLASS_NAME as TABLE_CLASS_NAME,
} from "./leaderboardTableStyles";

const RANK_CELL_CLASS_NAME =
  "tw-w-[4%] tw-text-center tw-font-semibold tw-tabular-nums";
const COLLECTOR_CELL_CLASS_NAME = "tw-max-w-0 tw-w-[28%] tw-text-left";
const METRIC_CELL_CLASS_NAME = "tw-w-auto tw-text-center tw-tabular-nums";
const GAP_CELL_CLASS_NAME = "tw-w-2 !tw-p-0";
const GROUP_HEADER_CELL_CLASS_NAME = "tw-text-center tw-text-iron-300";

interface Props {
  block: number | undefined;
  content: Content;
  collector: Collector;
  selectedSeason: number;
  searchWallets: string[];
  seasons: MemeSeason[];
  isLoading: boolean;
  setIsLoading: (isLoading: boolean) => void;
}

export default function LeaderboardInteractionsComponent(
  props: Readonly<Props>
) {
  const locale = useBrowserLocale();
  const [page, setPage] = useLeaderboardPage(props);
  const [sort, setSort] = useState<{
    sort: LeaderboardInteractionsSort;
    sort_direction: SortDirection;
  }>({
    sort: LeaderboardInteractionsSort.primary_purchases_count,
    sort_direction: SortDirection.DESC,
  });

  const { myFetchUrl, totalResults, leaderboard } =
    useFetchLeaderboard<LeaderboardInteractions>(
      "aggregated-activity",
      page,
      sort,
      {
        searchWallets: props.searchWallets,
        content: props.content,
        collector: props.collector,
        selectedSeason: props.selectedSeason,
      },
      props.setIsLoading
    );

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

  function printHeader(sortOption: LeaderboardInteractionsSort) {
    return (
      <LeaderboardSort sort_option={sortOption} sort={sort} setSort={setSort} />
    );
  }

  return (
    <>
      <LeaderboardTableScrollShell>
        <table className={clsx(TABLE_CLASS_NAME, styles["interactionsTable"])}>
          <thead>
            <tr>
              <th className={HEADER_CELL_CLASS_NAME} colSpan={2} />
              <th
                className={clsx(
                  HEADER_CELL_CLASS_NAME,
                  GROUP_HEADER_CELL_CLASS_NAME
                )}
                colSpan={2}
              >
                {t(locale, "networkBrowse.primaryPurchases")}
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              <th
                className={clsx(
                  HEADER_CELL_CLASS_NAME,
                  GROUP_HEADER_CELL_CLASS_NAME
                )}
                colSpan={2}
              >
                {t(locale, "networkBrowse.secondaryPurchases")}
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              <th
                className={clsx(
                  HEADER_CELL_CLASS_NAME,
                  GROUP_HEADER_CELL_CLASS_NAME
                )}
                colSpan={2}
              >
                {t(locale, "networkBrowse.sales")}
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              <th
                className={clsx(
                  HEADER_CELL_CLASS_NAME,
                  GROUP_HEADER_CELL_CLASS_NAME
                )}
                colSpan={4}
              >
                {t(locale, "nftActivity.filters.transfers")}
              </th>
            </tr>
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
                    : `x${formatInteger(locale, totalResults)}`}
                </span>
              </th>
              {/* primary purchases */}
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.count")}&nbsp;
                  {printHeader(
                    LeaderboardInteractionsSort.primary_purchases_count
                  )}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.value")}&nbsp;
                  {printHeader(
                    LeaderboardInteractionsSort.primary_purchases_value
                  )}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              {/* secondary purchases */}
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.count")}&nbsp;
                  {printHeader(
                    LeaderboardInteractionsSort.secondary_purchases_count
                  )}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.value")}&nbsp;
                  {printHeader(
                    LeaderboardInteractionsSort.secondary_purchases_value
                  )}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              {/* sales */}
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.count")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.sales_count)}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.value")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.sales_value)}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
              />
              {/* transfers */}
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "nftActivity.filters.airdrops")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.airdrops)}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.transfersIn")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.transfers_in)}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "networkBrowse.leaderboard.transfersOut")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.transfers_out)}
                </span>
              </th>
              <th
                className={clsx(HEADER_CELL_CLASS_NAME, METRIC_CELL_CLASS_NAME)}
              >
                <span className={HEADER_CONTENT_CLASS_NAME}>
                  {t(locale, "nftActivity.filters.burns")}&nbsp;
                  {printHeader(LeaderboardInteractionsSort.burns)}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.map((lead: LeaderboardInteractions, index) => {
              return (
                <tr className={ROW_CLASS_NAME} key={lead.consolidation_key}>
                  <td
                    className={clsx(BODY_CELL_CLASS_NAME, RANK_CELL_CLASS_NAME)}
                  >
                    {formatInteger(
                      locale,
                      index + 1 + (page - 1) * LEADERBOARD_PAGE_SIZE
                    )}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      COLLECTOR_CELL_CLASS_NAME
                    )}
                  >
                    <LeaderboardCollector
                      handle={lead.handle}
                      consolidationKey={lead.consolidation_key}
                      consolidationDisplay={lead.consolidation_display}
                      pfp={lead.pfp_url}
                      level={lead.level}
                    />
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.primary_purchases_count)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatNumber(
                      locale,
                      Math.round(lead.primary_purchases_value * 100) / 100
                    )}
                  </td>
                  <td
                    className={clsx(BODY_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
                  />
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.secondary_purchases_count)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatNumber(
                      locale,
                      Math.round(lead.secondary_purchases_value * 100) / 100
                    )}
                  </td>
                  <td
                    className={clsx(BODY_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
                  />
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.sales_count)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatNumber(
                      locale,
                      Math.round(lead.sales_value * 100) / 100
                    )}
                  </td>
                  <td
                    className={clsx(BODY_CELL_CLASS_NAME, GAP_CELL_CLASS_NAME)}
                  />
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.airdrops)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.transfers_in)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.transfers_out)}
                  </td>
                  <td
                    className={clsx(
                      BODY_CELL_CLASS_NAME,
                      METRIC_CELL_CLASS_NAME
                    )}
                  >
                    {formatInteger(locale, lead.burns)}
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
        pageSize={LEADERBOARD_PAGE_SIZE}
        setPage={setPage}
        block={props.block}
      />
    </>
  );
}
