"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { DATA_TABLE_HEADER_TEXT_CLASS_NAME } from "@/components/utils/table/tableStyles";
import Pagination from "../pagination/Pagination";
import { SortDirection } from "@/entities/ISort";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import { CardCollectorsSortHeader } from "./CardCollectorsSortHeader";
import type { NftTDHRanked } from "./NFTLeaderboard";
import {
  fetchNftTdhResults,
  NftLeaderboardCollectorRow,
  PAGE_SIZE,
} from "./NFTLeaderboard";
import {
  faSquareCaretUp,
  faSquareCaretDown,
} from "@fortawesome/free-solid-svg-icons";

const tableHeaderClassName = `tw-whitespace-nowrap tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-2 tw-py-2 tw-text-center tw-font-semibold tw-text-iron-400 md:tw-px-4 md:tw-py-3 ${DATA_TABLE_HEADER_TEXT_CLASS_NAME}`;

const MEME_LAB_BALANCE_SORT = "balance";

interface Props {
  readonly locale?: SupportedLocale;
  contract: string;
  nftId: number;
}

type LeaderboardRequest = {
  readonly page: number;
  readonly sortDirection: SortDirection;
};

type MemeLabLeaderboardData = {
  readonly count: number;
  readonly data: NftTDHRanked[];
};

export default function MemeLabLeaderboard(props: Readonly<Props>) {
  const browserLocale = useBrowserLocale();
  const locale = props.locale ?? browserLocale;
  const [request, setRequest] = useState<LeaderboardRequest>({
    page: 1,
    sortDirection: SortDirection.DESC,
  });
  const { data: leaderboardData, isFetched } = useQuery({
    queryKey: [
      "meme-lab-leaderboard",
      props.contract,
      props.nftId,
      request.page,
      MEME_LAB_BALANCE_SORT,
      request.sortDirection,
    ],
    queryFn: async ({ signal }): Promise<MemeLabLeaderboardData> => {
      const response = await fetchNftTdhResults({
        contract: props.contract,
        nftId: props.nftId,
        walletFilter: "",
        page: request.page,
        sort: MEME_LAB_BALANCE_SORT,
        sortDirection: request.sortDirection,
        signal,
      });
      const data: NftTDHRanked[] = response.data.map((lead, index) => {
        const rank = index + 1 + (request.page - 1) * PAGE_SIZE;
        return { ...lead, rank };
      });
      return { count: response.count, data };
    },
    placeholderData: keepPreviousData,
  });
  const totalResults = leaderboardData?.count ?? 0;
  const leaderboard = leaderboardData?.data ?? [];

  function handleSortChange(sortDirection: SortDirection) {
    setRequest({
      page: 1,
      sortDirection,
    });
  }

  function handlePageChange(newPage: number) {
    setRequest((current) => ({ ...current, page: newPage }));
  }

  function getCaretClassName(sortDirection: SortDirection) {
    const active = request.sortDirection === sortDirection;
    return `tw-h-3 tw-w-3 tw-transition-colors ${
      active ? "tw-text-white" : "tw-text-iron-500 hover:tw-text-white"
    }`;
  }

  const balanceLabel = t(locale, "theMemes.detail.collectors.balance");

  function printSortControls(label: string) {
    return (
      <span className="tw-flex tw-flex-col tw-items-center">
        <button
          type="button"
          onClick={() => handleSortChange(SortDirection.ASC)}
          className="tw-m-0 tw-flex tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0"
          aria-label={t(locale, "theMemes.detail.collectors.sortAscending", {
            label,
          })}
        >
          <FontAwesomeIcon
            icon={faSquareCaretUp}
            className={getCaretClassName(SortDirection.ASC)}
          />
        </button>
        <button
          type="button"
          onClick={() => handleSortChange(SortDirection.DESC)}
          className="tw-m-0 tw-flex tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0"
          aria-label={t(locale, "theMemes.detail.collectors.sortDescending", {
            label,
          })}
        >
          <FontAwesomeIcon
            icon={faSquareCaretDown}
            className={getCaretClassName(SortDirection.DESC)}
          />
        </button>
      </span>
    );
  }

  return (
    <section className="tw-scroll-mt-24 tw-pt-8" id="nft-leaderboard">
      <div className="tw-mb-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <h3 className="tw-mb-0 tw-text-lg tw-font-semibold tw-text-iron-100">
          {t(locale, "theMemes.detail.collectors.leaderboardTitle")}
        </h3>
      </div>
      <div className="tw-overflow-x-auto">
        <table className="tw-w-full tw-min-w-[28rem] tw-border-collapse md:tw-min-w-[640px]">
          <thead>
            <tr className="md:tw-border-0 md:tw-border-b md:tw-border-solid md:tw-border-iron-800">
              <th
                scope="col"
                className={`tw-w-12 tw-whitespace-nowrap tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-2 tw-py-2 tw-text-center tw-font-semibold tw-text-iron-400 ${DATA_TABLE_HEADER_TEXT_CLASS_NAME} md:tw-w-12 md:tw-border-b-0 md:tw-py-3 md:tw-pl-0 md:tw-pr-3 md:tw-text-left md:tw-text-xs md:tw-font-medium md:tw-leading-4 md:tw-text-iron-500`}
              >
                {t(locale, "theMemes.detail.collectors.rank")}
              </th>
              <th
                scope="col"
                className={`tw-min-w-[11rem] tw-whitespace-nowrap tw-border-0 tw-border-b tw-border-solid tw-border-iron-800 tw-px-2 tw-py-2 tw-text-left tw-font-semibold tw-text-iron-400 ${DATA_TABLE_HEADER_TEXT_CLASS_NAME} md:tw-min-w-[18rem] md:tw-border-b-0 md:tw-px-3 md:tw-py-3 md:tw-text-xs md:tw-font-medium md:tw-leading-4 md:tw-text-iron-500`}
              >
                {totalResults > 0
                  ? t(locale, "theMemes.detail.collectors.collectorCount", {
                      count: formatInteger(locale, totalResults),
                    })
                  : t(locale, "theMemes.detail.collectors.collector")}
              </th>
              <th
                scope="col"
                className={`${tableHeaderClassName} tw-border-l md:tw-hidden`}
              >
                <span className="tw-flex tw-items-center tw-justify-center tw-gap-1.5">
                  {balanceLabel}
                  {printSortControls(balanceLabel)}
                </span>
              </th>
              <CardCollectorsSortHeader
                label={balanceLabel}
                locale={locale}
                direction={request.sortDirection}
                onSort={handleSortChange}
                className="tw-hidden md:tw-table-cell md:tw-pl-10"
              />
            </tr>
          </thead>
          <tbody>
            {leaderboard.map((lead) => (
              <NftLeaderboardCollectorRow
                key={lead.consolidation_key}
                lead={lead}
                locale={locale}
              />
            ))}
          </tbody>
        </table>
      </div>
      {totalResults > 0 && (
        <div className="tw-flex tw-justify-center tw-pb-3 tw-pt-4">
          <Pagination
            page={request.page}
            pageSize={PAGE_SIZE}
            totalResults={totalResults}
            setPage={handlePageChange}
          />
        </div>
      )}
      {isFetched && leaderboard.length === 0 && (
        <div className="tw-py-5 tw-text-sm tw-font-medium tw-text-iron-400">
          {t(locale, "theMemes.detail.collectors.noResults")}
        </div>
      )}
    </section>
  );
}
