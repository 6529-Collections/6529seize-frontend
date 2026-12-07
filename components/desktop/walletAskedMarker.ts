"use client";

import { useSyncExternalStore } from "react";
import { sha256, stringToHex } from "viem";
import {
  readTabDurable,
  removeTabDurable,
  writeTabDurable,
} from "@/lib/storage/tab-durable-storage";

/**
 * Whether a forwarded transaction request has been put to the browser
 * wallet, shared by every tab of the browser page's origin (a reload or an
 * "Open the page again" tab opens the same request). While a wallet prompt
 * may still send it (one is open, ended in a wallet error, or sent it), no
 * tab offers Send or Decline for it again: a decline would claim nothing
 * was sent, and a second Send could buy twice.
 *
 * Each tab also keeps its own writes in memory, so storage that is blocked
 * or throws cannot bring Send or Decline back in that tab, and a copy in its
 * sessionStorage (`tab-durable-storage`), so "Clear Storage & Reload" or
 * another tab clearing localStorage cannot either.
 */
interface WalletAskedMarker {
  /** Wallet prompts opened for the request and not yet refused. */
  readonly open: readonly string[];
  /** A prompt ended in a wallet error, which may still have sent it. */
  readonly errored: boolean;
  /** A prompt returned a transaction hash. */
  readonly sent: boolean;
  /** When it was last written (ms), for pruning. */
  readonly at?: number;
}

const EMPTY: WalletAskedMarker = { open: [], errored: false, sent: false };
const PREFIX = "6529-wallet-asked:";
/** Markers older than this are removed when another one is written. */
const KEEP_FOR_MS = 24 * 60 * 60 * 1000;
const listeners = new Set<() => void>();
/** This tab's own writes, per request. */
const memory = new Map<string, WalletAskedMarker>();
const snapshots = new Map<
  string,
  {
    raw: string | null;
    own: WalletAskedMarker | undefined;
    value: WalletAskedMarker;
  }
>();

const storageKey = (requestId: string): string =>
  `${PREFIX}${sha256(stringToHex(requestId)).slice(2)}`;

function parse(raw: string | null): WalletAskedMarker {
  if (raw === null) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) throw new Error("shape");
    const fields = value as Record<string, unknown>;
    const open = Array.isArray(fields["open"])
      ? fields["open"].filter(
          (item): item is string => typeof item === "string"
        )
      : [];
    const at = fields["at"];
    return {
      open,
      errored: fields["errored"] === true,
      sent: fields["sent"] === true,
      ...(typeof at === "number" ? { at } : {}),
    };
  } catch {
    // Unreadable: assume the wallet may have it (fail closed).
    return { open: ["unreadable"], errored: true, sent: false };
  }
}

/** Both views together: anything either one holds still holds. */
function merge(
  stored: WalletAskedMarker,
  own: WalletAskedMarker | undefined
): WalletAskedMarker {
  if (own === undefined) return stored;
  return {
    open: [...new Set([...stored.open, ...own.open])],
    errored: stored.errored || own.errored,
    sent: stored.sent || own.sent,
  };
}

/** The request's marker now (for a click handler). */
export const readWalletAskedMarker = (requestId: string): WalletAskedMarker =>
  read(requestId);

/**
 * When this tab's copy is dated after the shared one, both together, dated
 * like this tab's copy; otherwise null, and the shared copy is adopted.
 */
function combineWhenOwnIsNewer(own: string, shared: string): string | null {
  const ownMarker = parse(own);
  const sharedMarker = parse(shared);
  if (
    ownMarker.at === undefined ||
    sharedMarker.at === undefined ||
    ownMarker.at <= sharedMarker.at
  ) {
    return null;
  }
  return JSON.stringify({
    ...merge(sharedMarker, ownMarker),
    at: ownMarker.at,
  });
}

function read(requestId: string): WalletAskedMarker {
  // Adopt the shared copy, unless this tab's is newer: a failed shared write
  // (a prompt opened after an earlier refusal, say) leaves the older shared
  // marker, which must not replace this tab's open prompt after a reload.
  // Then both copies are kept together, never this tab's alone: a clock that
  // stepped back can make this tab's copy look newer than another tab's
  // later prompt, and combining them can only hold longer.
  const raw = readTabDurable(storageKey(requestId), {
    adopt: true,
    reconcile: combineWhenOwnIsNewer,
  });
  const own = memory.get(requestId);
  const cached = snapshots.get(requestId);
  if (cached?.raw === raw && cached.own === own) return cached.value;
  const value = merge(parse(raw), own);
  snapshots.set(requestId, { raw, own, value });
  return value;
}

/** Removes other requests' markers older than a day. */
function prune(now: number, keep: string): void {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX) || key === keep) continue;
    const { at } = parse(localStorage.getItem(key));
    if (at !== undefined && now - at > KEEP_FOR_MS) removeTabDurable(key);
  }
}

function write(
  requestId: string,
  change: (current: WalletAskedMarker) => WalletAskedMarker
): void {
  const now = Date.now();
  const next = { ...change(read(requestId)), at: now };
  memory.set(requestId, next);
  const key = storageKey(requestId);
  // An older marker another tab reads still holds Send and Decline: keep it
  // when this write cannot replace it.
  writeTabDurable(key, JSON.stringify(next), { keepShared: true });
  try {
    prune(now, key);
  } catch {
    // Pruning waits for the next write.
  }
  for (const listener of listeners) listener();
}

/** Before a wallet prompt opens for the request; returns the prompt's token. */
export function markWalletAsked(requestId: string, token?: string): string {
  const own = token ?? globalThis.crypto.randomUUID();
  write(requestId, (current) => ({
    ...current,
    open: [...current.open, own],
  }));
  return own;
}

/** The wallet refused this prompt (nothing was sent by it). */
export const markWalletRefused = (requestId: string, token: string): void =>
  write(requestId, (current) => ({
    ...current,
    open: current.open.filter((item) => item !== token),
  }));

/** The prompt ended in a wallet error: it may have sent the transaction. */
export const markWalletErrored = (requestId: string): void =>
  write(requestId, (current) => ({ ...current, errored: true }));

/** The prompt returned a transaction hash. */
export const markWalletSent = (requestId: string, token: string): void =>
  write(requestId, (current) => ({
    open: current.open.filter((item) => item !== token),
    errored: current.errored,
    sent: true,
  }));

/** Whether any prompt for the request may still send it, or sent it. */
export const walletMayHaveSent = (marker: WalletAskedMarker): boolean =>
  marker.open.length > 0 || marker.errored || marker.sent;

/** @api Forgets this tab's own writes between tests (a new page load). */
export function __resetWalletAskedMemoryForTests(): void {
  memory.clear();
  snapshots.clear();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(PREFIX)) listener();
  };
  globalThis.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener("storage", onStorage);
  };
}

/** The request's marker, kept current across this tab's writes and other tabs'. */
export function useWalletAskedMarker(
  requestId: string | null
): WalletAskedMarker {
  return useSyncExternalStore(
    subscribe,
    () => (requestId === null ? EMPTY : read(requestId)),
    () => EMPTY
  );
}
