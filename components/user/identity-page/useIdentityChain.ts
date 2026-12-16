"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  readChainSince,
  readChainIdentityOf,
  readIdentityControl,
  readIdentityValidators,
  readMade,
  readWaitingApprovals,
  readWalletRules,
  type ChainIdentityRead,
} from "@/lib/identity-page/chainReads";
import { readWalletHoldings } from "@/lib/identity-page/walletHoldings";

const STALE_MS = 60_000;
const KEY = [QueryKey.CHAIN_IDENTITY, "identity-page"] as const;

/** The identity's primary wallet in lower case; 6529.io can leave it out. */
export function primaryWalletOf(profile: ApiIdentity): string | null {
  const primary = profile.primary_wallet as string | null | undefined;
  return typeof primary === "string" && primary !== ""
    ? primary.toLowerCase()
    : null;
}

/** The identity's wallets, its primary first. */
export function walletsOf(profile: ApiIdentity): string[] {
  const primary = primaryWalletOf(profile);
  const all = (profile.wallets ?? []).map((wallet) =>
    wallet.wallet.toLowerCase()
  );
  return [...new Set([...(primary ? [primary] : []), ...all])];
}

/** Whether this build reads the 6529 chain at all. */
export const readsChain = (): boolean => getChainGatewayUrl() !== null;

/**
 * The read of the identity on the 6529 chain that an identity page shows
 * for a 6529.io identity's wallets: the page's own read, so a reader of it
 * elsewhere shares its answer.
 */
export function chainIdentityOfQuery(wallets: readonly string[]) {
  return {
    queryKey: [...KEY, "identity", wallets.join(",")],
    queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
      readChainIdentityOf(wallets, signal),
    enabled: readsChain() && wallets.length > 0,
    staleTime: STALE_MS,
  };
}

/** The 6529.io identity's identity on the 6529 chain; null when it has none. */
export function useChainIdentityOf(profile: ApiIdentity) {
  return useQuery(chainIdentityOfQuery(walletsOf(profile)));
}

/**
 * When the identity came onto the chain: the identity read's createdMs,
 * else its creation block's time; null when neither is known.
 */
export function useChainSince(identity: ChainIdentityRead | null | undefined) {
  const createdMs =
    typeof identity?.createdMs === "number" ? identity.createdMs : null;
  const height = identity?.createdHeight ?? null;
  return useQuery({
    queryKey: [...KEY, "chain-since", createdMs, height],
    queryFn: ({ signal }) =>
      identity ? readChainSince(identity, signal) : Promise.resolve(null),
    enabled:
      readsChain() &&
      !!identity &&
      (createdMs !== null || (typeof height === "number" && height > 0)),
    staleTime: Infinity,
  });
}

export function useIdentityValidators(
  identity: ChainIdentityRead | null | undefined
) {
  return useQuery({
    queryKey: [
      ...KEY,
      "validators",
      identity?.principalId ?? null,
      identity?.wallets.join(",") ?? "",
      // The wallet that stands for it: a new one is a new read.
      identity?.validatorSeat?.account ?? null,
      identity?.seatDefault?.account ?? null,
    ],
    queryFn: ({ signal }) => readIdentityValidators(identity!, signal),
    enabled: readsChain() && !!identity,
    staleTime: STALE_MS,
  });
}

export function useWalletHoldings(wallets: readonly string[]) {
  return useQuery({
    queryKey: [...KEY, "holdings", wallets.join(",")],
    queryFn: ({ signal }) =>
      Promise.all(
        wallets.map((wallet) => readWalletHoldings(wallet as Hex, signal))
      ),
    enabled: readsChain() && wallets.length > 0,
    staleTime: STALE_MS,
  });
}

/** Each wallet's daily limit and recovery, on your own page only. */
export function useWalletRules(wallets: readonly string[], enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "rules", wallets.join(",")],
    queryFn: ({ signal }) =>
      Promise.all(wallets.map((wallet) => readWalletRules(wallet, signal))),
    enabled: readsChain() && enabled && wallets.length > 0,
    staleTime: STALE_MS,
  });
}

export function useWaitingApprovals(
  wallets: readonly string[],
  enabled: boolean
) {
  return useQuery({
    queryKey: [...KEY, "approvals", wallets.join(",")],
    queryFn: async ({ signal }) => {
      const rows = (
        await Promise.all(
          wallets.map((wallet) =>
            readWaitingApprovals(wallet as Hex, signal, wallets)
          )
        )
      ).flat();
      // Two of your wallets in one shared wallet list its payments twice.
      return rows.filter(
        (row, index) =>
          rows.findIndex((other) => other.proposalId === row.proposalId) ===
          index
      );
    },
    enabled: readsChain() && enabled && wallets.length > 0,
    staleTime: STALE_MS,
  });
}

export function useIdentityControl(principalId: Hex | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "control", principalId ?? null],
    queryFn: ({ signal }) => readIdentityControl(principalId!, signal),
    enabled: readsChain() && !!principalId,
    staleTime: STALE_MS,
    // A failed read, or one whose devices didn't read, is asked again in a
    // moment, as the Wallets and Control tabs say.
    refetchInterval: (query) =>
      query.state.status === "error" || query.state.data?.devices === null
        ? 10_000
        : false,
  });
}

/**
 * The identity's control read (its long-standing wallets and changes
 * waiting), under the key the page's wallet changes read it by, so the
 * two share one read.
 */
export function useChainControlOf(principalId: Hex | null) {
  return useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "control", principalId],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityControl(principalId!, signal),
    enabled: readsChain() && !!principalId,
    staleTime: 5_000,
  });
}

export function useMade(principalId: Hex | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "made", principalId ?? null],
    queryFn: ({ signal }) => readMade(principalId!, signal),
    enabled: readsChain() && !!principalId,
    staleTime: STALE_MS,
  });
}
