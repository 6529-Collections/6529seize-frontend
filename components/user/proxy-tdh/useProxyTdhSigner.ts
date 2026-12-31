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
 * Why the connected wallet cannot change the signed-in identity's proxy
 * TDH. `null` when it can.
 *
 * The form's gate and the signer's check must agree, or a wallet that
 * satisfies the form can still fail the signature with no reason shown.
 * These reasons make that difference visible instead of silent.
 */
export type ProxyTdhSignerStop =
  | "chain-off"
  | "loading"
  | "not-signed-in"
  | "proxy"
  | "no-wallet"
  | "other-wallet";

export interface ProxyTdhSigner {
  readonly wallet: Hex | null;
  readonly identity: ApiIdentity | null;
  /** Why there is no signer; null when `wallet` is set. */
  readonly stop: ProxyTdhSignerStop | null;
}

/**
 * The connected wallet when it can change the signed-in identity's proxy
 * TDH: one of that identity's wallets, with no proxy active. Null
 * otherwise, with `stop` saying why.
 */
export function useProxyTdhSigner(): ProxyTdhSigner {
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const address = useContext(SeizeConnectContext)?.address;
  const identity = connectedProfile ?? null;

  if (!isChainIdentityEnabled()) {
    return { wallet: null, identity, stop: "chain-off" };
  }
  if (fetchingProfile) {
    return { wallet: null, identity, stop: "loading" };
  }
  if (identity === null) {
    return { wallet: null, identity: null, stop: "not-signed-in" };
  }
  if (activeProfileProxy) {
    return { wallet: null, identity, stop: "proxy" };
  }
  if (typeof address !== "string") {
    return { wallet: null, identity, stop: "no-wallet" };
  }
  const wallet = address.toLowerCase() as Hex;
  if (!walletsOf(identity).includes(wallet)) {
    return { wallet: null, identity, stop: "other-wallet" };
  }
  return { wallet, identity, stop: null };
}
