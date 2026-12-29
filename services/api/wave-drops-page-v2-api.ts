import type { ApiWaveDropsFeedV2 } from "@/generated/models/ApiWaveDropsFeedV2";
import {
  commonApiFetch,
  commonApiFetchWithRetry,
} from "@/services/api/common-api";
import { DEFAULT_WAVE_DROPS_RETRY_OPTIONS } from "@/services/api/wave-drops-v2-helpers";
import type { FetchWaveDropsV2Props } from "./wave-drops-v2.types";

/** One page of a wave's drops as the API sends it, before mapping. */
export async function fetchWaveDropsPageV2({
  waveId,
  limit,
  serialNoLimit,
  searchStrategy,
  dropType,
  signal,
  headers,
  withRetry = false,
}: Omit<
  FetchWaveDropsV2Props,
  "page" | "includeFullMetadata" | "includeTopRaters"
>): Promise<ApiWaveDropsFeedV2> {
  const params: Record<string, string> = {
    limit: limit.toString(),
    respect_drop_reply_collapse: "true",
  };

  if (typeof serialNoLimit === "number") {
    params["serial_no_limit"] = `${serialNoLimit}`;
  }

  if (searchStrategy !== undefined) {
    params["search_strategy"] = searchStrategy;
  }

  if (dropType !== undefined) {
    params["drop_type"] = dropType;
  }

  const request = {
    endpoint: `v2/waves/${waveId}/drops`,
    params,
    signal,
    headers,
  };

  return withRetry
    ? await commonApiFetchWithRetry<ApiWaveDropsFeedV2>({
        ...request,
        retryOptions: DEFAULT_WAVE_DROPS_RETRY_OPTIONS,
      })
    : await commonApiFetch<ApiWaveDropsFeedV2>(request);
}
