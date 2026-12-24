"use client";

import type { Hex } from "viem";
import { useAccount } from "wagmi";
import { useSeizeConnectContext } from "./SeizeConnectContext";

/**
 * The wallet that is connected now, which is the one that signs. It can
 * differ from the active profile's address: switching profiles, or signing
 * one out, doesn't move the wallet connection.
 */
export function useConnectedWallet(): {
  readonly wallet: Hex | undefined;
  /** No wallet yet, but a connection is still being restored or made. */
  readonly isPending: boolean;
} {
  const { address } = useAccount();
  const { isWalletConnectionPending } = useSeizeConnectContext();
  return { wallet: address, isPending: !address && isWalletConnectionPending };
}
