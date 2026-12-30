import { useQuery } from "@tanstack/react-query";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  commonApiFetch,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { getWaveQueryKey } from "@/services/api/wave-query";

interface UseWaveDataProps {
  waveId: string | null;
  refetchInterval?: number | undefined;
  onWaveNotFound?: (() => void) | undefined;
}

export const useWaveData = ({
  waveId,
  refetchInterval = Infinity,
  onWaveNotFound = () => {},
}: UseWaveDataProps) => {
  const query = useQuery<ApiWave>({
    queryKey: getWaveQueryKey(waveId),
    queryFn: async () => {
      if (!waveId) {
        return Promise.reject(new Error("Attempted fetch with null waveId")); // Prevent API call
      }
      return await commonApiFetch<ApiWave>({
        endpoint: `waves/${waveId}`,
        errorMode: "structured",
        cache: "no-store",
      });
    },

    staleTime: 60000,
    enabled: !!waveId,
    refetchInterval,
    retry: (failureCount, error) => {
      if (error?.message === "Attempted fetch with null waveId") {
        return false; // Don't retry our artificial error
      }
      const status = getStructuredApiErrorStatus(error);
      if (
        (error as unknown) === `Wave ${waveId ?? ""} not found` ||
        status === 404
      ) {
        onWaveNotFound();
        return false;
      }
      if (status === 401 || status === 403) return false;
      return failureCount < 3;
    },
    retryDelay(failureCount) {
      return failureCount * 1000;
    },
  });
  // React Query retains the old row on a failed background read. Access
  // errors must not leave an old name, content or controls on the screen.
  if (query.isError && query.data) {
    const status = getStructuredApiErrorStatus(query.error);
    if (
      status === 401 ||
      status === 403 ||
      status === 404 ||
      (query.error as unknown) === `Wave ${waveId ?? ""} not found`
    ) {
      return { ...query, data: undefined };
    }
  }
  return query;
};
