import type { ApiDropV2PageWithoutCount } from "@/generated/models/ApiDropV2PageWithoutCount";
import {
  commonApiFetch,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { ApiDropMainType } from "@/generated/models/ApiDropMainType";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ApiSubmissionDropStatus } from "@/generated/models/ApiSubmissionDropStatus";

type DropApprovalTiming = {
  readonly over_threshold_since_ms?: number | null;
};

export const DEFAULT_WAVE_DROPS_RETRY_OPTIONS = {
  maxRetries: 2,
  initialDelayMs: 300,
  backoffFactor: 1.5,
  jitter: 0.1,
} as const;

export const getDropEndpointId = (dropId: string): string =>
  encodeURIComponent(dropId);

export const getNormalizedDropId = (dropId: string): string => {
  const normalizedDropId = dropId.trim();
  if (!normalizedDropId) {
    throw new Error("Cannot fetch drop without a drop id");
  }
  return normalizedDropId;
};

const isAbortFetchError = (error: unknown): boolean => {
  if (error instanceof DOMException && error.name === "AbortError") {
    return true;
  }

  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }

  const maybeAbortError = error as
    | { readonly code?: unknown; readonly name?: unknown }
    | null
    | undefined;

  return (
    maybeAbortError?.name === "AbortError" ||
    maybeAbortError?.code === "ERR_CANCELED"
  );
};

export const rethrowAbortFetchError = (error: unknown) => {
  if (isAbortFetchError(error)) {
    throw error;
  }
};

export const getDropType = (drop: ApiDropV2): ApiDropType => {
  if (drop.drop_type === ApiDropMainType.Chat) {
    return ApiDropType.Chat;
  }

  if (drop.submission_context?.status === ApiSubmissionDropStatus.Winner) {
    return ApiDropType.Winner;
  }

  return ApiDropType.Participatory;
};

export const getWinningContext = (drop: ApiDropV2) => {
  const voting = drop.submission_context?.voting;
  if (drop.submission_context?.status !== ApiSubmissionDropStatus.Winner) {
    return undefined;
  }

  return {
    place: voting?.place ?? 0,
    awards: [],
    decision_time: 0,
    sale_time: null,
    sale_price: null,
    sale_price_currency: null,
  };
};

export const getDropApprovalTiming = (drop: ApiDropV2): DropApprovalTiming => {
  const overThresholdSinceMs = drop.submission_context?.over_threshold_since_ms;

  return typeof overThresholdSinceMs === "number"
    ? { over_threshold_since_ms: overThresholdSinceMs }
    : {};
};

function isTransientDropBatchError(error: unknown): boolean {
  const status = getStructuredApiErrorStatus(error);
  if (status !== undefined) return status >= 500 && status < 600;

  return (
    error instanceof TypeError ||
    (error instanceof Error && error.message.startsWith("Network "))
  );
}

export async function requestDropBatchV2(
  dropIds: readonly string[],
  signal: AbortSignal | undefined,
  retryTransient: boolean
): Promise<ApiDropV2PageWithoutCount> {
  const fetchBatch = () =>
    commonApiFetch<ApiDropV2PageWithoutCount>({
      endpoint: "v2/drops",
      params: {
        ids: dropIds.map(getNormalizedDropId).join(","),
        page_size: dropIds.length.toString(),
      },
      signal,
      ...(retryTransient ? { errorMode: "structured" } : {}),
    });

  try {
    return await fetchBatch();
  } catch (error) {
    if (
      retryTransient &&
      !signal?.aborted &&
      isTransientDropBatchError(error)
    ) {
      return fetchBatch();
    }
    throw error;
  }
}
