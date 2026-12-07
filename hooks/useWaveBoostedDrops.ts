"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import { TimeWindow, TIME_WINDOW_MS } from "@/types/boosted-drops.types";
import { fetchBoostedDropsV2 } from "@/services/api/wave-drops-v2-api";

interface UseWaveBoostedDropsProps {
  readonly waveId: string;
  readonly wave?: ApiWave | undefined;
  readonly limit?: number;
  readonly timeWindow?: TimeWindow;
  readonly enabled?: boolean;
}

const DEFAULT_LIMIT = 10;
const STALE_TIME = 60000; // 1 minute
const REFETCH_INTERVAL = 30000; // 30 seconds

export function useWaveBoostedDrops({
  waveId,
  wave,
  limit = DEFAULT_LIMIT,
  timeWindow = TimeWindow.DAY,
  enabled = true,
}: UseWaveBoostedDropsProps) {
  return useQuery<ApiDrop[]>({
    queryKey: [QueryKey.BOOSTED_DROPS, { waveId, limit, timeWindow }],
    queryFn: wave
      ? () =>
          fetchBoostedDropsV2({
            waveId,
            wave,
            limit,
            countOnlyBoostsAfter: Date.now() - TIME_WINDOW_MS[timeWindow],
          })
      : skipToken,
    enabled: enabled && !!waveId,
    staleTime: STALE_TIME,
    refetchInterval: REFETCH_INTERVAL,
    retry: 2,
    retryDelay: (attemptIndex) => attemptIndex * 1000,
  });
}
