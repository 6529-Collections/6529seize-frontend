"use client";

import { useEffect, useMemo } from "react";
import {
  type InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { commonApiFetch } from "@/services/api/common-api";
import {
  getDefaultQueryRetry,
  WAVE_LOGS_PARAMS,
} from "@/components/react-query-wrapper/utils/query-utils";
import type { ApiWaveLog } from "@/generated/models/ApiWaveLog";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";

const PAGE_SIZE = WAVE_LOGS_PARAMS.limit;
const MAX_LOGS_PER_REQUEST = 100;

// TanStack shares one signal across the pages of a single refresh. Keep
// surplus pages only for that refresh so later polls always read fresh logs.
const refreshPages = new WeakMap<AbortSignal, Map<number, ApiWaveLog[]>>();

interface UseWaveActivityLogsProps {
  readonly waveId: string;
  readonly connectedProfileHandle: string | undefined;
  readonly reverse: boolean;
  readonly dropId: string | null;
  readonly logTypes: string[];
  readonly enabled?: boolean | undefined;
}

export function useWaveActivityLogs({
  waveId,
  connectedProfileHandle,
  reverse,
  dropId,
  logTypes,
  enabled = true,
}: UseWaveActivityLogsProps) {
  const queryClient = useQueryClient();

  const canFetch = enabled && !!connectedProfileHandle;
  const serializedLogTypes = logTypes.join(",");

  const queryKey = useMemo(
    () => [
      QueryKey.WAVE_LOGS,
      {
        waveId,
        limit: WAVE_LOGS_PARAMS.limit,
        dropId,
        logTypes: serializedLogTypes,
      },
    ],
    [waveId, dropId, serializedLogTypes]
  );

  const options = useMemo(
    () => ({
      queryKey,
      queryFn: async ({
        pageParam,
        signal,
      }: {
        pageParam: number;
        signal: AbortSignal;
      }) => {
        const buffered = refreshPages.get(signal)?.get(pageParam);
        if (buffered) return buffered;

        // Refresh the loaded range in batches, but load only one page on scroll.
        const loaded =
          queryClient.getQueryData<InfiniteData<ApiWaveLog[]>>(queryKey);
        const remaining = (loaded?.pages.length ?? 0) * PAGE_SIZE - pageParam;
        const limit = Math.min(
          MAX_LOGS_PER_REQUEST,
          Math.max(PAGE_SIZE, remaining)
        );
        const params: Record<string, string> = {
          limit: String(limit),
          offset: String(pageParam),
        };
        if (dropId) {
          params["drop_id"] = dropId;
        }
        if (serializedLogTypes) {
          params["log_types"] = serializedLogTypes;
        }
        const rows = await commonApiFetch<ApiWaveLog[]>({
          endpoint: `waves/${waveId}/logs`,
          params,
          signal,
        });
        if (limit === PAGE_SIZE) return rows;

        const pages = new Map<number, ApiWaveLog[]>();
        for (let offset = PAGE_SIZE; offset < limit; offset += PAGE_SIZE) {
          pages.set(pageParam + offset, rows.slice(offset, offset + PAGE_SIZE));
        }
        refreshPages.set(signal, pages);
        return rows.slice(0, PAGE_SIZE);
      },
      initialPageParam: 0,
      getNextPageParam: (lastPage: ApiWaveLog[], allPages: ApiWaveLog[][]) =>
        lastPage.length === PAGE_SIZE ? allPages.length * PAGE_SIZE : null,
      staleTime: 60000,
      ...getDefaultQueryRetry(),
    }),
    [queryKey, queryClient, waveId, dropId, serializedLogTypes]
  );

  useEffect(() => {
    if (canFetch) {
      void queryClient.prefetchInfiniteQuery({ ...options, pages: 3 });
    }
  }, [canFetch, options, queryClient]);

  const { data, fetchNextPage, hasNextPage, isLoading, isFetchingNextPage } =
    useInfiniteQuery({
      ...options,
      placeholderData: keepPreviousData,
      enabled: canFetch,
      refetchInterval: 30000,
    });

  const logs = useMemo(() => {
    const newLogs = data?.pages.flat() ?? [];
    return reverse ? newLogs.reverse() : newLogs;
  }, [data, reverse]);

  return {
    logs,
    fetchNextPage,
    hasNextPage,
    isLoading,
    isFetchingNextPage,
  };
}
