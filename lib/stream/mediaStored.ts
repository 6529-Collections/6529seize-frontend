import type { Hex } from "viem";

import { contentStoreAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { getStreamInstance } from "./instances";

/** A missing piece is distinct from a failed contract read. */
export function mediaStored(fileId: Hex): Promise<boolean> {
  return getStreamClient().readContract({
    address: getStreamInstance().addresses.contentStore,
    abi: contentStoreAbi,
    functionName: "isComplete",
    args: [fileId],
  });
}
