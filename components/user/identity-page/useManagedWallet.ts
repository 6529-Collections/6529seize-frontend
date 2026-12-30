"use client";

import type { Hex } from "viem";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import type { useIdentityChainSummary } from "./IdentityHeaderChain";

/** The wallet used for both the row badges and the owner's changes. */
export function useManagedWallet(
  isOwn: boolean,
  summary: ReturnType<typeof useIdentityChainSummary>
) {
  const { address } = useSeizeConnectContext();
  const active = useChainIdentityActive();
  const chainOn = summary.ready && isOwn && isChainIdentityEnabled() && active;
  const signedIn = chainOn && address ? (address as Hex) : null;
  const wallet =
    signedIn &&
    summary.chainIdentity &&
    summary.wallets.includes(signedIn.toLowerCase())
      ? signedIn
      : null;
  return { wallet, chainOn, signedIn };
}
