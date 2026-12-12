"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readHeld, readNetwork, readOps } from "@/lib/chain-transactions/reads";
import { earlierWaits, type Say } from "@/lib/chain-transactions/send";
import {
  openFrom,
  recordsSnapshot,
  subscribeRecords,
  txStateOf,
  type TxRecord,
} from "@/lib/chain-transactions/status";

/** The query key for a Transactions read. */
export const txKey = (...parts: readonly unknown[]) =>
  [QueryKey.CHAIN_IDENTITY, "transactions", ...parts] as const;

const lowerHex = (address: string | undefined): Hex | null =>
  address === undefined ? null : (address.toLowerCase() as Hex);

const noChange = (): (() => void) => () => undefined;
const afterHydration = (): boolean => true;
const duringHydration = (): boolean => false;

/**
 * What every Transactions screen reads first: whether the page has
 * hydrated (`ready`), whether the 6529 Network is open here, the
 * signed-in wallet (`wallet`, whose identity the screens read) and the
 * wallet connected to sign (`connected`, usually the same), what the
 * chain runs, the network it signs for, and the identity.
 *
 * The server doesn't know the signed-in wallet, and this browser may know
 * it before the page hydrates; until `ready`, every screen shows the same
 * "loading" line the server did.
 */
export function useTxBase() {
  const ready = useSyncExternalStore(noChange, afterHydration, duringHydration);
  const open = useChainIdentityActive();
  const { address: signedIn } = useSeizeConnectContext();
  const { address } = useAccount();
  const connected = lowerHex(address);
  const wallet = lowerHex(signedIn) ?? connected;

  const ops = useQuery({
    queryKey: txKey("ops"),
    queryFn: ({ signal }) => readOps(signal),
    enabled: open,
    staleTime: 60_000,
  });

  const network = useQuery({
    queryKey: txKey("network"),
    queryFn: ({ signal }) => readNetwork(signal),
    enabled: open,
    staleTime: 300_000,
  });

  const identity = useQuery({
    queryKey: txKey("identity", wallet),
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(wallet as Hex, signal),
    enabled: open && wallet !== null,
    staleTime: 15_000,
  });

  return { ready, open, wallet, connected, ops, network, identity };
}

const serverRecords = (): null => null;

/**
 * The records this browser keeps, newest first; null on the server and
 * while the page hydrates, before this browser's store is read.
 */
export const useTxRecords = (): readonly TxRecord[] | null =>
  useSyncExternalStore<readonly TxRecord[] | null>(
    subscribeRecords,
    recordsSnapshot,
    serverRecords
  );

/** An address's held transfers, at the head; refreshed each half minute. */
export function useHeld(address: string | null, enabled = true) {
  return useQuery({
    queryKey: txKey("held", address),
    queryFn: ({ signal }) => readHeld(address as string, signal),
    enabled: enabled && address !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
  });
}

/**
 * Send's and Claim's check 9 for `wallet`: whether a transaction this
 * browser sent from it still waits for a block (earlierWaits), read from
 * the chain every few seconds while one may.
 */
export function useEarlierWaiting(wallet: Hex | null, now: number): Say | null {
  const records = useTxRecords();
  const open =
    wallet === null || records === null ? [] : openFrom(records, wallet, now);
  const reads = useQueries({
    queries: open.map((record) => ({
      queryKey: txKey("tx", record.txId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        chainGateway.readTx(record.txId, signal),
      refetchInterval: 4_000,
    })),
  });
  return earlierWaits(
    open.map((record, i) => {
      const data = reads[i]?.data;
      return data === undefined
        ? undefined
        : txStateOf(data, record.expiresAt, now);
    })
  );
}
