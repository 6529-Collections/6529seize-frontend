"use client";

import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { walletKey } from "@/lib/chain-waves/heldWrites";

/**
 * Whose waves writes followed in this browser a page holds and shows: the
 * connected wallet, lowercase; null with no wallet connected, or while
 * acting as a proxy, when it holds and shows none.
 */
export function useChainViewer(): string | null {
  const { address } = useSeizeConnectContext();
  const { activeProfileProxy } = useAuth();
  return activeProfileProxy ? null : walletKey(address);
}
