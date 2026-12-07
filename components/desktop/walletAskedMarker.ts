"use client";

import { useSyncExternalStore } from "react";
import { sha256, stringToHex } from "viem";

/**
 * Whether a forwarded transaction request has been put to the browser
 * wallet, shared by every tab of the browser page's origin (a reload or an
 * "Open the page again" tab opens the same request). While a wallet prompt
 * may still send it (one is open, ended in a wallet error, or sent it), no
 * tab offers Send or Decline for it again: a decline would claim nothing
 * was sent, and a second Send could buy twice.
 */
export interface WalletAskedMarker {
  /** Wallet prompts opened for the request and not yet refused. */
  readonly open: readonly string[];
  /** A prompt ended in a wallet error, which may still have sent it. */
  readonly errored: boolean;
  /** A prompt returned a transaction hash. */
  readonly sent: boolean;
}

const EMPTY: WalletAskedMarker = { open: [], errored: false, sent: false };
const PREFIX = "6529-wallet-asked:";
const listeners = new Set<() => void>();
const snapshots = new Map<
  string,
  { raw: string | null; value: WalletAskedMarker }
>();

const storageKey = (requestId: string): string =>
  `${PREFIX}${sha256(stringToHex(requestId)).slice(2)}`;

function parse(raw: string | null): WalletAskedMarker {
  if (raw === null) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return EMPTY;
    const fields = value as Record<string, unknown>;
    const open = Array.isArray(fields["open"])
      ? fields["open"].filter(
          (item): item is string => typeof item === "string"
        )
      : [];
    return {
      open,
      errored: fields["errored"] === true,
      sent: fields["sent"] === true,
    };
  } catch {
    // Unreadable: assume the wallet may have it (fail closed).
    return { open: ["unreadable"], errored: true, sent: false };
  }
}

/** The request's marker now (for a click handler). */
export const readWalletAskedMarker = (requestId: string): WalletAskedMarker =>
  read(requestId);

function read(requestId: string): WalletAskedMarker {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey(requestId));
  } catch {
    return EMPTY;
  }
  const cached = snapshots.get(requestId);
  if (cached?.raw === raw) return cached.value;
  const value = parse(raw);
  snapshots.set(requestId, { raw, value });
  return value;
}

function write(
  requestId: string,
  change: (current: WalletAskedMarker) => WalletAskedMarker
): void {
  try {
    localStorage.setItem(
      storageKey(requestId),
      JSON.stringify(change(read(requestId)))
    );
  } catch {
    // Without storage the tab's own state still applies.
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
