"use client";

import { useContext } from "react";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/authContext";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

const walletsOf = (identity: ApiIdentity): string[] =>
  [identity.primary_wallet, ...(identity.wallets ?? []).map((w) => w.wallet)]
    .filter((wallet): wallet is string => typeof wallet === "string")
    .map((wallet) => wallet.trim().toLowerCase());

/**
 * The connected wallet when it can change the signed-in identity's proxy
 * TDH: one of that identity's wallets, with no proxy active. Null
 * otherwise, and the page shows no button to change it.
 */
export function useProxyTdhSigner(): {
  readonly wallet: Hex | null;
  readonly identity: ApiIdentity | null;
} {
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const address = useContext(SeizeConnectContext)?.address;
  const identity = connectedProfile ?? null;
  const wallet =
    isChainIdentityEnabled() &&
    !fetchingProfile &&
    identity !== null &&
    !activeProfileProxy &&
    typeof address === "string" &&
    walletsOf(identity).includes(address.toLowerCase())
      ? (address.toLowerCase() as Hex)
      : null;
  return { wallet, identity };
}
