import type { Hex } from "viem";
import { publicEnv } from "@/config/env";

/** The 6529 Network this build expects drafts for, when it names one. */
export const configuredNetworkId = (): Hex | null => {
  const value = publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID?.trim().toLowerCase();
  return value === undefined || value === "" ? null : (value as Hex);
};
