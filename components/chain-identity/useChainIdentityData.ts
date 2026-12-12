"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { RATING_MATTER } from "@/lib/chain-identity/identityOps";
import {
  settlePendingSessionKey,
  usableSessionKey,
} from "@/lib/chain-identity/session";
import {
  readIdentityBalance,
  readRaterSpent,
  readWalletBalance,
} from "@/lib/chain-identity/state";
import { useChainRuleVersionQuery } from "./chainRuleVersion";

/** How often a key waiting for its grant to be final is checked. */
const PENDING_KEY_POLL_MS = 15_000;

/**
 * The wallet's identity at the head, as one read: the page and the
 * redirect to the identity page share it.
 */
export const chainIdentityByWalletQuery = (wallet: Hex | undefined) => ({
  queryKey: [QueryKey.CHAIN_IDENTITY, "by-wallet", wallet?.toLowerCase()],
  queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
    chainGateway.getIdentityByWallet(wallet as Hex, signal),
  enabled: !!wallet,
  staleTime: 5_000,
});

/**
 * The connected wallet's identity, balances and session key, read at the
 * head, the key waiting for its grant to be final, and the chain's rule
 * version (null while unknown).
 */
export function useChainIdentityData(wallet: Hex | undefined) {
  const queryClient = useQueryClient();
  const walletKey = wallet?.toLowerCase();

  const identity = useQuery(chainIdentityByWalletQuery(wallet));

  const ops = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "ops"],
    queryFn: ({ signal }) => chainGateway.getOps(signal),
    enabled: !!wallet,
    staleTime: 60_000,
  });

  const ruleVersion = useChainRuleVersionQuery(!!wallet);

  const principalId = identity.data?.principalId ?? null;
  const asset = ops.data?.currencyAsset ?? null;

  const balances = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "balances", walletKey, principalId],
    queryFn: async ({ signal }) => ({
      wallet: await readWalletBalance(wallet as Hex, asset as Hex, signal),
      identity:
        principalId === null
          ? null
          : await readIdentityBalance(principalId, asset as Hex, signal),
    }),
    enabled: !!wallet && asset !== null && identity.isSuccess,
    staleTime: 5_000,
  });

  // What the identity has given in REP and in NIC; its TDH caps each.
  const given = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "given", principalId],
    queryFn: async ({ signal }) => {
      const [rep, nic] = await Promise.all([
        readRaterSpent(principalId as Hex, RATING_MATTER.REP, signal),
        readRaterSpent(principalId as Hex, RATING_MATTER.NIC, signal),
      ]);
      return { rep, nic };
    },
    enabled: principalId !== null,
    staleTime: 5_000,
  });

  const session = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "session", principalId],
    queryFn: () => usableSessionKey(principalId as Hex),
    enabled: principalId !== null,
    staleTime: 30_000,
  });

  // A key kept when a block took its grant: checked on load and while it
  // waits, made the key once the grant is final, dropped when a final
  // block refused it or it was lost. Either way the key shown changes.
  const pendingSession = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "session-pending", principalId],
    queryFn: async ({ signal }) => {
      const pending = await settlePendingSessionKey(
        principalId as Hex,
        Date.now(),
        signal
      );
      if (pending === null) {
        void queryClient.invalidateQueries({
          queryKey: [QueryKey.CHAIN_IDENTITY, "session", principalId],
        });
      }
      return pending;
    },
    enabled: principalId !== null,
    refetchInterval: (query) =>
      query.state.data ? PENDING_KEY_POLL_MS : false,
  });

  const refresh = useCallback(
    () =>
      queryClient.invalidateQueries({ queryKey: [QueryKey.CHAIN_IDENTITY] }),
    [queryClient]
  );

  return {
    identity,
    ops,
    ruleVersion,
    balances,
    given,
    session,
    pendingSession,
    refresh,
  } as const;
}
