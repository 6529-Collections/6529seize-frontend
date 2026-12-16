"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import type { Hex } from "viem";
import { useAccount } from "wagmi";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type { AccountAnswer } from "@/lib/chain-transactions/do/fieldValues";
import {
  readAccountKind,
  readHeld,
  readIdentityByHandle,
  readNetwork,
  readOps,
} from "@/lib/chain-transactions/reads";
import {
  earlierWaits,
  handleOf,
  type Say,
} from "@/lib/chain-transactions/send";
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

/** A read as the checks take it: undefined while asked, "unknown" if it failed. */
export function answerOf<T>(read: {
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly data: T | undefined;
}): T | "unknown" | undefined {
  if (read.isPending) {
    return undefined;
  }
  return read.isError ? "unknown" : read.data;
}

/** The handle typed, or null for an address, an ID or no handle. */
const handleTyped = (typed: string): string | null =>
  /^0x/i.test(typed.trim()) ? null : handleOf(typed.trim());

/** The 64-digit account typed, lowercase; null for anything else. */
const accountTyped = (typed: string): string | null =>
  /^0x[0-9a-fA-F]{64}$/.test(typed.trim()) ? typed.trim().toLowerCase() : null;

/** The read of the identity a handle names. */
const handleQuery = (handle: string | null) => ({
  queryKey: txKey("handle", handle),
  queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
    readIdentityByHandle(handle as string, signal),
  enabled: handle !== null,
  staleTime: 30_000,
});

/** The read of what a 64-digit account is. */
const accountQuery = (account: string | null) => ({
  queryKey: txKey("account", account),
  queryFn: ({ signal }: { readonly signal: AbortSignal }) =>
    readAccountKind(account as string, signal),
  enabled: account !== null,
  staleTime: 30_000,
});

/**
 * useAccountLookup for a form with several such fields: what each text
 * typed is, by the text trimmed, asked once typing stops. A text the
 * typing hasn't settled on has no answer yet.
 */
export function useAccountLookups(
  typed: readonly string[]
): ReadonlyMap<string, AccountAnswer> {
  // Code-unit order, as .sort() gave, with the comparison written out.
  const now = [...new Set(typed.map((text) => text.trim()))].sort((a, b) => {
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  });
  const settled = new Set(useDebouncedValue(now.join("\n"), 300).split("\n"));
  const asked = now.filter((text) => settled.has(text));
  const handles = asked.map(handleTyped);
  const accounts = asked.map(accountTyped);
  const handleReads = useQueries({ queries: handles.map(handleQuery) });
  const accountReads = useQueries({ queries: accounts.map(accountQuery) });
  const out = new Map<string, AccountAnswer>();
  asked.forEach((text, i) => {
    const handleRead = handleReads[i];
    const handle =
      handles[i] === null || handleRead === undefined
        ? undefined
        : answerOf(handleRead);
    const accountKind =
      accounts[i] === null ? undefined : accountReads[i]?.data;
    out.set(text, {
      ...(handle === undefined ? {} : { handle }),
      ...(accountKind === undefined ? {} : { accountKind }),
    });
  });
  return out;
}

/**
 * What a handle or a 64-digit account typed in a field is, asked once
 * typing stops: the identity a handle names (undefined while asked, or
 * while the typing hasn't settled on it), and an account's kind.
 */
export function useAccountLookup(typed: string) {
  const settled = useDebouncedValue(typed.trim(), 300);
  const handle = handleTyped(settled);
  const handleRead = useQuery(handleQuery(handle));
  const account = accountTyped(settled);
  const accountRead = useQuery(accountQuery(account));
  const typedHandle = handleTyped(typed);
  return {
    handle:
      typedHandle === null || typedHandle !== handle
        ? undefined
        : answerOf(handleRead),
    accountKind: accountRead.data,
  };
}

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
