import type { OwnerBalance, OwnerBalanceMemes } from "@/entities/IBalances";
import type { MemeSeason, MemeSeasonResponse } from "@/entities/ISeason";
import type { ConsolidatedTDH } from "@/entities/ITDH";
import type { ApiCollectedStats } from "@/generated/models/ApiCollectedStats";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { STATS_QUERY_KEY } from "./constants";
import {
  getSafeCollectedStatsIdentityKey,
  getSafeStatsPath,
  isAbortError,
} from "./helpers";
import type {
  UseCollectedStatsDataArgs,
  UseCollectedStatsDataResult,
} from "./types";

type CollectedStatsFetchState = {
  readonly shouldFetchCollectedStats: boolean;
  readonly shouldFetchSeasons: boolean;
  readonly shouldFetchOwnerBalance: boolean;
  readonly shouldFetchBalanceMemes: boolean;
};

const DETAILS_DATA_STALE_TIME = 60_000;

const fetchStatsQuery = async <T>({
  endpoint,
  fallback,
  signal,
}: {
  readonly endpoint: string | null;
  readonly fallback: T;
  readonly signal: AbortSignal;
}): Promise<T> => {
  if (endpoint === null) {
    return fallback;
  }

  try {
    const result = await commonApiFetch<T | undefined>({
      endpoint,
      signal,
    });
    return result ?? fallback;
  } catch (error: unknown) {
    if (isAbortError(error)) {
      throw error;
    }
    return fallback;
  }
};

const getCollectedStatsFetchState = ({
  collectedStatsIdentityKey,
  initialStatsData,
  isDetailsOpen,
  statsPath,
}: {
  readonly collectedStatsIdentityKey: string | null;
  readonly initialStatsData: UseCollectedStatsDataArgs["initialStatsData"];
  readonly isDetailsOpen: boolean;
  readonly statsPath: string | null;
}): CollectedStatsFetchState => {
  return {
    shouldFetchCollectedStats:
      collectedStatsIdentityKey !== null &&
      initialStatsData.initialCollectedStats === undefined,
    shouldFetchSeasons:
      isDetailsOpen &&
      statsPath !== null &&
      initialStatsData.initialSeasons.length === 0,
    shouldFetchOwnerBalance:
      isDetailsOpen &&
      statsPath !== null &&
      initialStatsData.initialOwnerBalance === undefined,
    shouldFetchBalanceMemes:
      isDetailsOpen &&
      statsPath !== null &&
      initialStatsData.initialBalanceMemes.length === 0,
  };
};

const buildCollectedStatsDataResult = ({
  balanceMemes,
  collectedStats,
  initialStatsData,
  ownerBalance,
  seasons,
  shouldFetchBalanceMemes,
  shouldFetchCollectedStats,
  shouldFetchOwnerBalance,
  shouldFetchSeasons,
  shouldFetchTdh,
  statsPath,
  tdh,
}: {
  readonly balanceMemes: OwnerBalanceMemes[] | undefined;
  readonly collectedStats: ApiCollectedStats | undefined;
  readonly initialStatsData: UseCollectedStatsDataArgs["initialStatsData"];
  readonly ownerBalance: OwnerBalance | undefined;
  readonly seasons: MemeSeason[] | undefined;
  readonly shouldFetchBalanceMemes: boolean;
  readonly shouldFetchCollectedStats: boolean;
  readonly shouldFetchOwnerBalance: boolean;
  readonly shouldFetchSeasons: boolean;
  readonly shouldFetchTdh: boolean;
  readonly statsPath: string | null;
  readonly tdh: ConsolidatedTDH | undefined;
}): Omit<UseCollectedStatsDataResult, "isDetailsLoading"> => ({
  statsPath,
  collectedStats: shouldFetchCollectedStats
    ? collectedStats
    : initialStatsData.initialCollectedStats,
  seasons: shouldFetchSeasons
    ? (seasons ?? [])
    : initialStatsData.initialSeasons,
  tdh: shouldFetchTdh ? tdh : initialStatsData.initialTdh,
  ownerBalance: shouldFetchOwnerBalance
    ? ownerBalance
    : initialStatsData.initialOwnerBalance,
  balanceMemes: shouldFetchBalanceMemes
    ? (balanceMemes ?? [])
    : initialStatsData.initialBalanceMemes,
});

export function useCollectedStatsData({
  profile,
  initialStatsData,
  isDetailsOpen,
}: Readonly<UseCollectedStatsDataArgs>): UseCollectedStatsDataResult {
  // The wallet selector filters custody and activity; collection progress and
  // set details always use the confirmed profile consolidation.
  const statsPath = getSafeStatsPath(profile);
  const collectedStatsIdentityKey = getSafeCollectedStatsIdentityKey(profile);
  const consolidationKey = profile.consolidation_key;
  const tdhEndpoint = consolidationKey
    ? `tdh/consolidation/${encodeURIComponent(consolidationKey)}`
    : null;
  const shouldFetchTdh =
    isDetailsOpen &&
    tdhEndpoint !== null &&
    initialStatsData.initialTdh === undefined;
  const {
    shouldFetchCollectedStats,
    shouldFetchSeasons,
    shouldFetchOwnerBalance,
    shouldFetchBalanceMemes,
  } = getCollectedStatsFetchState({
    collectedStatsIdentityKey,
    initialStatsData,
    isDetailsOpen,
    statsPath,
  });

  const { data: fetchedCollectedStats } = useQuery<ApiCollectedStats | null>({
    queryKey: [STATS_QUERY_KEY, "collected-stats", collectedStatsIdentityKey],
    enabled: shouldFetchCollectedStats,
    retry: false,
    queryFn: ({ signal }) =>
      fetchStatsQuery<ApiCollectedStats | null>({
        endpoint:
          collectedStatsIdentityKey === null
            ? null
            : `collected-stats/${encodeURIComponent(collectedStatsIdentityKey)}`,
        fallback: null,
        signal,
      }),
  });

  const { data: fetchedSeasons, isLoading: seasonsLoading } = useQuery<
    MemeSeason[]
  >({
    queryKey: [STATS_QUERY_KEY, "seasons"],
    enabled: shouldFetchSeasons,
    retry: false,
    staleTime: Infinity,
    queryFn: ({ signal }) =>
      fetchStatsQuery<MemeSeasonResponse[]>({
        endpoint: "new_memes_seasons",
        fallback: [],
        signal,
      }),
  });

  const { data: fetchedTdh, isLoading: tdhLoading } =
    useQuery<ConsolidatedTDH | null>({
      queryKey: [STATS_QUERY_KEY, "tdh", tdhEndpoint],
      enabled: shouldFetchTdh,
      retry: false,
      staleTime: DETAILS_DATA_STALE_TIME,
      queryFn: ({ signal }) =>
        fetchStatsQuery<ConsolidatedTDH | null>({
          endpoint: tdhEndpoint,
          fallback: null,
          signal,
        }),
    });

  const { data: fetchedOwnerBalance, isLoading: ownerBalanceLoading } =
    useQuery<OwnerBalance | null>({
      queryKey: [STATS_QUERY_KEY, "owner-balance", statsPath],
      enabled: shouldFetchOwnerBalance,
      retry: false,
      staleTime: DETAILS_DATA_STALE_TIME,
      queryFn: ({ signal }) =>
        fetchStatsQuery<OwnerBalance | null>({
          endpoint: statsPath === null ? null : `owners-balances/${statsPath}`,
          fallback: null,
          signal,
        }),
    });

  const { data: fetchedBalanceMemes, isLoading: balanceMemesLoading } =
    useQuery<OwnerBalanceMemes[]>({
      queryKey: [STATS_QUERY_KEY, "balance-memes", statsPath],
      enabled: shouldFetchBalanceMemes,
      retry: false,
      staleTime: DETAILS_DATA_STALE_TIME,
      queryFn: ({ signal }) =>
        fetchStatsQuery<OwnerBalanceMemes[]>({
          endpoint:
            statsPath === null ? null : `owners-balances/${statsPath}/memes`,
          fallback: [],
          signal,
        }),
    });

  return {
    isDetailsLoading:
      seasonsLoading ||
      tdhLoading ||
      ownerBalanceLoading ||
      balanceMemesLoading,
    ...buildCollectedStatsDataResult({
      balanceMemes: fetchedBalanceMemes,
      collectedStats: fetchedCollectedStats ?? undefined,
      initialStatsData,
      ownerBalance: fetchedOwnerBalance ?? undefined,
      seasons: fetchedSeasons,
      shouldFetchBalanceMemes,
      shouldFetchCollectedStats,
      shouldFetchOwnerBalance,
      shouldFetchSeasons,
      shouldFetchTdh,
      statsPath,
      tdh: fetchedTdh ?? undefined,
    }),
  };
}
