"use client";

import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiMemeLab } from "@/generated/models/ApiMemeLab";
import { SortDirection } from "@/entities/ISort";
import {
  toMemeLabExtendedData,
  toMemeLabNft,
} from "@/services/api/meme-lab-card";
import { fetchAllMemeLabs, fetchMemeLabs } from "@/services/api/meme-labs";
import { MemeLabSort } from "@/types/enums";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export const MEME_LAB_PAGE_SIZE = 40;

const MEME_LAB_STALE_TIME = 5 * 60 * 1000;
const EMPTY_CARDS: ApiMemeLab[] = [];
const STAT_SORTS = new Set<MemeLabSort>([
  MemeLabSort.COLLECTIONS,
  MemeLabSort.HODLERS,
  MemeLabSort.UNIQUE_PERCENT,
  MemeLabSort.UNIQUE_PERCENT_EX_MUSEUM,
]);
const MARKET_SORTS = new Set<MemeLabSort>([
  MemeLabSort.FLOOR_PRICE,
  MemeLabSort.MARKET_CAP,
  MemeLabSort.HIGHEST_OFFER,
  MemeLabSort.VOLUME,
]);

function getAgeApiDirection(sortDirection: SortDirection) {
  return sortDirection === SortDirection.ASC ? "desc" : "asc";
}

export function useMemeLabCatalog(
  sort: MemeLabSort,
  sortDirection: SortDirection,
  page: number
) {
  const isAgeSort = sort === MemeLabSort.AGE;
  const needsStats = STAT_SORTS.has(sort);
  const needsMarket = MARKET_SORTS.has(sort);
  const ageApiDirection = getAgeApiDirection(sortDirection);

  const ageQuery = useQuery({
    queryKey: [
      QueryKey.NFTS,
      {
        scope: "meme-lab-catalog-page",
        page,
        pageSize: MEME_LAB_PAGE_SIZE,
        direction: ageApiDirection,
      },
    ],
    queryFn: ({ signal }) =>
      fetchMemeLabs(
        {
          page,
          page_size: MEME_LAB_PAGE_SIZE,
          sort_direction: ageApiDirection,
          include_metadata: true,
        },
        { signal }
      ),
    enabled: isAgeSort,
    staleTime: MEME_LAB_STALE_TIME,
  });

  const completeNftsQuery = useQuery({
    queryKey: [
      QueryKey.NFTS,
      { scope: "meme-lab-catalog-complete", needsStats, needsMarket },
    ],
    queryFn: ({ signal }) =>
      fetchAllMemeLabs(
        {
          include_metadata: true,
          include_stats: needsStats,
          include_market_data: needsMarket,
        },
        { signal }
      ),
    enabled: !isAgeSort,
    staleTime: MEME_LAB_STALE_TIME,
  });

  const cards =
    (isAgeSort ? ageQuery.data?.data : completeNftsQuery.data) ?? EMPTY_CARDS;
  const nfts = useMemo(() => cards.map(toMemeLabNft), [cards]);
  const nftMetas = useMemo(
    () =>
      cards.map(toMemeLabExtendedData).filter((stats) => stats !== undefined),
    [cards]
  );
  const activeQuery = isAgeSort ? ageQuery : completeNftsQuery;

  return {
    nfts,
    nftMetas,
    totalResults: isAgeSort
      ? (ageQuery.data?.count ?? 0)
      : (completeNftsQuery.data?.length ?? 0),
    isLoading: activeQuery.isPending,
    isInitialError: activeQuery.isError,
    isRetrying: activeQuery.isFetching,
    retry: activeQuery.refetch,
  };
}
