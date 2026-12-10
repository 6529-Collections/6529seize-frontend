import type { ApiDrop } from "@/generated/models/ApiDrop";
import { getStructuredApiErrorStatus } from "@/services/api/common-api";
import { fetchDropsV2ByIds } from "@/services/api/wave-drops-v2-api";

function isTransientDropBatchError(error: unknown): boolean {
  const status = getStructuredApiErrorStatus(error);
  if (status !== undefined) return status >= 500 && status < 600;

  return (
    error instanceof TypeError ||
    (error instanceof Error && error.message.startsWith("Network "))
  );
}

export async function fetchWaveReactionBatch(
  dropIds: readonly string[],
  signal?: AbortSignal
): Promise<ApiDrop[]> {
  const fetchBatch = () =>
    fetchDropsV2ByIds({ dropIds, signal, errorMode: "structured" });

  try {
    return await fetchBatch();
  } catch (error) {
    if (signal?.aborted || !isTransientDropBatchError(error)) {
      throw error;
    }
    return fetchBatch();
  }
}
