import type { Hex } from "viem";

import type { ChainTxRead } from "@/lib/chain-identity/gateway";
import type { MessageKey } from "@/i18n/messages";

import "@/i18n/namespaces/transactions";

import type { Say } from "./send";

/**
 * Where a signed transaction stands, in the 6529 validator app's states
 * (send.js's transfer page): waiting for a block, in a block, final,
 * failed with only its fee paid, dropped, expired after its hour, or
 * replaced. One sentence each. And the plain record each transaction
 * keeps in this browser: what was signed, which the gateway's own read
 * (GET /v1/tx/{id}) doesn't carry.
 */

export type TxState =
  | "waiting"
  | "in_block"
  | "final"
  | "failed"
  | "dropped"
  | "expired"
  | "replaced";

/** The state from the gateway's read of the transaction at `now`. */
export function txStateOf(
  read: ChainTxRead | null,
  expiresAt: number,
  now: number,
  replaced = false
): TxState {
  if (replaced) {
    return "replaced";
  }
  const tx = read?.tx ?? null;
  if (tx === null) {
    return now >= expiresAt ? "expired" : "dropped";
  }
  switch (tx.status) {
    case "final":
      return "final";
    case "failed":
      return "failed";
    case "in_block":
      return "in_block";
    case "pending":
      return now >= expiresAt ? "expired" : "waiting";
  }
}

/** Whether the state can still change. */
export const isSettled = (state: TxState): boolean =>
  state === "final" ||
  state === "failed" ||
  state === "expired" ||
  state === "replaced";

const STATE_KEYS: Readonly<Record<TxState, MessageKey>> = {
  waiting: "transactions.state.waiting",
  in_block: "transactions.state.inBlock",
  final: "transactions.state.final",
  failed: "transactions.state.failed",
  dropped: "transactions.state.dropped",
  expired: "transactions.state.expired",
  replaced: "transactions.state.replaced",
};

const STATE_TONES: Readonly<Record<TxState, Say["tone"]>> = {
  waiting: "dim",
  in_block: "dim",
  final: "ok",
  failed: "bad",
  dropped: "dim",
  expired: "bad",
  replaced: "bad",
};

/** The one sentence for a state. */
export function stateWords(
  state: TxState,
  values: Readonly<Record<string, string | number>> = {}
): Say {
  return { tone: STATE_TONES[state], key: STATE_KEYS[state], values };
}

function messageOf(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === "string" ? error : "";
}

/** A refusal's code ("0x0305") and name from the gateway's message. */
export function refusalOf(
  error: unknown
): { readonly code: string; readonly name: string } | null {
  const message = messageOf(error);
  const match = /(0x[0-9a-fA-F]{4})\s+([A-Z0-9_]+)/.exec(message);
  return match
    ? { code: (match[1] ?? "").toLowerCase(), name: match[2] ?? "" }
    : null;
}

/** A draft or submit refused because its place in line is gone: replaced. */
export const placeGone = (error: unknown): boolean => {
  const code = refusalOf(error)?.code;
  return code === "0x0301" || code === "0x0381";
};

/** The refusals a transfer or a claim can meet, by the chain's name. */
const REFUSALS: Readonly<
  Record<"send" | "claim", Readonly<Record<string, MessageKey>>>
> = {
  send: {
    FEE_NOT_COVERED: "transactions.refused.send.balance",
    INSUFFICIENT_BALANCE: "transactions.refused.send.balance",
    PENDING_LIMIT: "transactions.refused.send.pendingLimit",
    PENDING_TOO_SMALL: "transactions.refused.send.tooSmall",
    SIGNED_BEFORE_HOLD: "transactions.refused.send.signAgain",
    WALLET_LOCKED: "transactions.refused.send.locked",
    IDENTITY_HELD: "transactions.refused.send.identityHeld",
  },
  claim: {
    NOT_PENDING_RECIPIENT: "transactions.refused.claim.notPending",
    CLAIM_CREDITS_EXCEEDED: "transactions.refused.claim.tooMany",
    PENDING_TOO_SMALL: "transactions.refused.claim.fee",
    INSUFFICIENT_BALANCE: "transactions.refused.claim.fee",
    FEE_NOT_COVERED: "transactions.refused.claim.fee",
    IDENTITY_HELD: "transactions.refused.claim.identityHeld",
    PRE_IDENTITY_OP: "transactions.refused.claim.principal",
  },
};

/** The chain's names for the codes its message may give without one. */
const NAMES: Readonly<Record<string, string>> = {
  "0x0305": "FEE_NOT_COVERED",
  "0x2902": "PENDING_LIMIT",
  "0x2903": "NOT_PENDING_RECIPIENT",
  "0x2906": "PENDING_TOO_SMALL",
  "0x290e": "SIGNED_BEFORE_HOLD",
  "0x2109": "IDENTITY_HELD",
  "0x020c": "PRE_IDENTITY_OP",
};

/**
 * A refusal in the page's words, or null to use the site's own. 0x2109
 * gets words only when the node names it: under held transfers a claim is
 * principal zero, which the chain never holds.
 */
export function refusalWords(
  error: unknown,
  kind: "send" | "claim"
): Say | null {
  const refusal = refusalOf(error);
  if (refusal === null) {
    return null;
  }
  const name = refusal.name === "" ? (NAMES[refusal.code] ?? "") : refusal.name;
  const key = REFUSALS[kind][name];
  return key === undefined ? null : { tone: "bad", key };
}

/** What this browser keeps of a transaction it signed. */
export interface TxRecord {
  readonly txId: Hex;
  readonly kind: "send" | "claim";
  readonly from: Hex;
  /** Send: the recipient, and the handle it was typed as. */
  readonly to?: Hex;
  readonly toHandle?: string | null;
  /** Send: the amount; Claim: the total claimed. */
  readonly amount: string;
  /** Claim: how many transfers it takes. */
  readonly items?: number;
  /** Send: when a held transfer comes back, ms; null when it lands at once. */
  readonly heldUntil?: number | null;
  readonly feeMost: string;
  /** The sponsor whose allowance pays the fee. */
  readonly sponsor?: Hex | null;
  readonly signedAt: number;
  readonly expiresAt: number;
  /** The identity's handle, where the wallet is in one. */
  readonly fromHandle?: string | null;
  /** Its place in line went to another transaction (0x0301, 0x0381). */
  readonly replaced?: boolean;
}

const STORE = "6529.transactions.records";
const KEEP = 50;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function parseRecords(raw: string | null | undefined): TxRecord[] {
  if (raw === null || raw === undefined || raw === "") {
    return [];
  }
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter(
          (r): r is TxRecord =>
            isRecord(r) &&
            typeof r["txId"] === "string" &&
            /^0x[0-9a-f]{64}$/.test(r["txId"]) &&
            (r["kind"] === "send" || r["kind"] === "claim")
        )
      : [];
  } catch {
    return [];
  }
}

/** The records this browser keeps, newest first. */
export const readRecords = (): TxRecord[] =>
  parseRecords(storage()?.getItem(STORE));

export const recordOf = (txId: string): TxRecord | null =>
  readRecords().find((r) => r.txId === txId.toLowerCase()) ?? null;

/** Told when this page changes the records; "storage" tells other tabs. */
const CHANGED = "6529:transactions-records";

export function keepRecord(record: TxRecord): void {
  const store = storage();
  if (store === null) {
    return;
  }
  const rest = readRecords().filter((r) => r.txId !== record.txId);
  try {
    store.setItem(STORE, JSON.stringify([record, ...rest].slice(0, KEEP)));
  } catch {
    // A full or blocked store keeps no record; the transaction still goes.
  }
  globalThis.dispatchEvent(new Event(CHANGED));
}

/** Marks a kept record replaced: its place in line was taken. */
export function markReplaced(txId: string): void {
  const record = recordOf(txId);
  if (record !== null) {
    keepRecord({ ...record, replaced: true });
  }
}

/** For useSyncExternalStore: calls back when the records change. */
export function subscribeRecords(onChange: () => void): () => void {
  globalThis.addEventListener("storage", onChange);
  globalThis.addEventListener(CHANGED, onChange);
  return () => {
    globalThis.removeEventListener("storage", onChange);
    globalThis.removeEventListener(CHANGED, onChange);
  };
}

let snapshot: { raw: string | null; list: readonly TxRecord[] } = {
  raw: null,
  list: [],
};

/** For useSyncExternalStore: the same list until the store changes. */
export function recordsSnapshot(): readonly TxRecord[] {
  const raw = storage()?.getItem(STORE) ?? null;
  if (raw !== snapshot.raw) {
    snapshot = { raw, list: parseRecords(raw) };
  }
  return snapshot.list;
}
