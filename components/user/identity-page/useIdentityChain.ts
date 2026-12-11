"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import {
  readBlockTime,
  readChainIdentityOf,
  readIdentityControl,
  readIdentityValidators,
  readMade,
  readWaitingApprovals,
  readWalletHoldings,
  readWalletRules,
  type ChainIdentityRead,
} from "@/lib/identity-page/chainReads";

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

/** The 6529.io identity's identity on the 6529 chain; null when it has none. */
export function useChainIdentityOf(profile: ApiIdentity) {
  const wallets = walletsOf(profile);
  return useQuery({
    queryKey: [...KEY, "identity", wallets.join(",")],
    queryFn: ({ signal }) => readChainIdentityOf(wallets, signal),
    enabled: readsChain() && wallets.length > 0,
    staleTime: STALE_MS,
  });
}

/** When the identity came onto the chain, from its first block's time. */
export function useChainSince(identity: ChainIdentityRead | null | undefined) {
  const height = identity?.createdHeight ?? null;
  return useQuery({
    queryKey: [...KEY, "block-time", height],
    queryFn: ({ signal }) => readBlockTime(height ?? 0, signal),
    enabled: readsChain() && typeof height === "number" && height > 0,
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
