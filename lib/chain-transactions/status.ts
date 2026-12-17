import type { Hex } from "viem";

import type { ChainTxRead } from "@/lib/chain-identity/gateway";
import { ChainNonceGoneError } from "@/lib/chain-identity/operation";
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
      return tx.final === false ? "in_block" : "final";
    case "failed":
      return "failed";
    case "in_block":
      return "in_block";
    case "pending":
      return now >= expiresAt ? "expired" : "waiting";
  }
}

/**
 * The records this browser kept of transactions `wallet` signed that a
 * block may still take: not replaced, and not past their expiry at `now`.
 */
export const openFrom = (
  records: readonly TxRecord[],
  wallet: string,
  now: number
): TxRecord[] =>
  records.filter(
    (r) =>
      r.from === wallet.toLowerCase() &&
      r.replaced !== true &&
      now < r.expiresAt
  );

/**
 * Whether the state can still change. A failed transaction is settled
 * only once its block is final (`failedIsFinal`): until then another
 * block could take it with a different result.
 */
export const isSettled = (
  state: TxState,
  read: ChainTxRead | null = null
): boolean =>
  state === "final" ||
  (state === "failed" && failedIsFinal(read)) ||
  state === "expired" ||
  state === "replaced";

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Whether the block that refused a transaction is final: the node says
 * so beside its status or in its row, or its finalized height has
 * reached that block.
 */
export function failedIsFinal(read: ChainTxRead | null): boolean {
  const tx = read?.tx ?? null;
  if (tx?.status !== "failed") {
    return false;
  }

  const row: unknown = (tx as { readonly row?: unknown }).row;
  const block = isObject(row) && isObject(row["block"]) ? row["block"] : null;
  if (tx.final === false || block?.["final"] === false) return false;
  if (tx.final === true || block?.["final"] === true) {
    return true;
  }
  const blockHeight = block?.["height"];
  const height =
    tx.height ?? (typeof blockHeight === "number" ? blockHeight : null);
  const finalized = read?.heights.finalizedHeight ?? null;
  return height !== null && finalized !== null && finalized >= height;
}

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

/**
 * A draft or submit refused because its place in line is gone: replaced.
 * So is a signed draft whose nonce another write took before its submit.
 */
export const placeGone = (error: unknown): boolean => {
  if (error instanceof ChainNonceGoneError) {
    return true;
  }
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What the chain's own read says (GET /v1/tx/{id}), the same in any browser. */
export interface ChainTxFacts {
  /** A transfer, a claim or another kind, by its operation; null while the read doesn't say. */
  readonly kind: "send" | "claim" | "other" | null;
  /** The height of the block that holds it. */
  readonly height: number | null;
  /** What it paid in its block (its result's feePaid). */
  readonly feePaid: bigint | null;
}

const KINDS: Readonly<Record<number, "send" | "claim">> = {
  0x0901: "send",
  0x0903: "claim",
};

function opTypeOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value;
  }
  return typeof value === "string" && /^0x[0-9a-fA-F]{1,4}$/.test(value)
    ? Number.parseInt(value.slice(2), 16)
    : null;
}

/** The read's facts beyond the state; all null until the chain has it. */
export function chainTxFacts(
  read: ChainTxRead | null | undefined
): ChainTxFacts {
  // The read carries more than ChainTxStatus types: opType and the result's
  // feePaid (chain-api tx_status).
  const tx: unknown = read?.tx ?? null;
  if (!isRecord(tx)) {
    return { kind: null, height: null, feePaid: null };
  }
  const op = opTypeOf(tx["opType"]);
  const height = tx["height"];
  const result = tx["result"];
  const paid = isRecord(result) ? result["feePaid"] : undefined;
  return {
    kind: op === null ? null : (KINDS[op] ?? "other"),
    height: typeof height === "number" ? height : null,
    feePaid:
      typeof paid === "string" && /^\d{1,39}$/.test(paid) ? BigInt(paid) : null,
  };
}

/**
 * What this browser keeps of a transaction it signed: the values of the
 * checked draft the wallet signed, never the form's input. The chain's
 * read (GET /v1/tx/{id}) gives its state, block and fee in any browser,
 * but not these; they show only in the browser that signed it.
 */
export interface TxRecord {
  readonly txId: Hex;
  readonly kind: "send" | "claim";
  /** The signing wallet: the header's keyId. */
  readonly from: Hex;
  /** Send: the body's recipient address. */
  readonly to?: Hex;
  /** Send: the body's amount. Claim: the total the chosen transfers held. */
  readonly amount: string;
  /** Claim: how many transfers it takes, the body's pendingIds. */
  readonly items?: number;
  /** Send: when a held transfer comes back, ms; null when it lands at once. */
  readonly heldUntil?: number | null;
  /** The header's maxFee. */
  readonly feeMost: string;
  /** The sponsor of the allowance the header names; null for the wallet's own fee. */
  readonly sponsor?: Hex | null;
  readonly signedAt: number;
  /** The header's expiresAt. */
  readonly expiresAt: number;
  /** Its place in line went to another transaction (0x0301, 0x0381). */
  readonly replaced?: boolean;
}

/** An address from its word (twelve zero bytes, then the address). */
function addressOfWord(value: unknown): Hex | null {
  if (typeof value !== "string") {
    return null;
  }
  const word = value.toLowerCase();
  return /^0x0{24}[0-9a-f]{40}$/.test(word) ? `0x${word.slice(26)}` : null;
}

const decimal = (value: unknown): string | null => {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^\d{1,78}$/.test(text) ? text : null;
};

/**
 * A record from the checked draft the wallet signed: the signer, fee
 * limit and window from its header; a send's amount and recipient, and a
 * claim's pendingIds, from its body. `also` adds what the draft doesn't
 * hold: what each claimed transfer holds, a held transfer's return date,
 * the sponsor's address. Null where one of them is missing.
 */
export function signedRecord(
  kind: "send" | "claim",
  signed: {
    readonly txId: Hex;
    readonly typedData: { readonly message: Readonly<Record<string, unknown>> };
  },
  also: {
    /** Claim: what each transfer it may take holds, by pendingId. */
    readonly claimAmounts?: ReadonlyMap<string, bigint>;
    readonly heldUntil?: number | null;
    readonly sponsor?: Hex | null;
    readonly signedAt: number;
  }
): TxRecord | null {
  const header = signed.typedData.message["header"];
  const body = signed.typedData.message["body"];
  if (!isRecord(header) || !isRecord(body)) {
    return null;
  }
  const from = addressOfWord(header["keyId"]);
  const feeMost = decimal(header["maxFee"]);
  const expiresAt = Number(decimal(header["expiresAt"]));
  if (from === null || feeMost === null || !Number.isSafeInteger(expiresAt)) {
    return null;
  }
  const base = {
    txId: signed.txId,
    kind,
    from,
    feeMost,
    sponsor: whole(header["feeMode"]) === 1n ? (also.sponsor ?? null) : null,
    signedAt: also.signedAt,
    expiresAt,
  };
  if (kind === "claim") {
    const total = claimTotal(body["pendingIds"], also.claimAmounts);
    return total === null
      ? null
      : { ...base, amount: total.amount.toString(), items: total.items };
  }
  const to = addressOfWord(body["recipient"]);
  const amount = decimal(body["amount"]);
  return to === null || amount === null
    ? null
    : { ...base, to, amount, heldUntil: also.heldUntil ?? null };
}

/** The total the signed pendingIds hold; null where one isn't known. */
function claimTotal(
  ids: unknown,
  amounts: ReadonlyMap<string, bigint> | undefined
): { readonly amount: bigint; readonly items: number } | null {
  if (!Array.isArray(ids) || amounts === undefined) {
    return null;
  }
  let amount = 0n;
  for (const id of ids) {
    const held =
      typeof id === "string" ? amounts.get(id.toLowerCase()) : undefined;
    if (held === undefined) {
      return null;
    }
    amount += held;
  }
  return { amount, items: ids.length };
}

function whole(value: unknown): bigint | null {
  const text = decimal(value);
  return text === null ? null : BigInt(text);
}

const STORE = "6529.transactions.records";
const KEEP = 50;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const isAddress = (value: unknown): boolean =>
  typeof value === "string" && /^0x[0-9a-f]{40}$/.test(value);

/** A record as this page writes it; anything else in the store is skipped. */
function isKept(r: unknown): r is TxRecord {
  return (
    isRecord(r) &&
    typeof r["txId"] === "string" &&
    /^0x[0-9a-f]{64}$/.test(r["txId"]) &&
    (r["kind"] === "send" || r["kind"] === "claim") &&
    isAddress(r["from"]) &&
    (r["to"] === undefined || isAddress(r["to"])) &&
    decimal(r["amount"]) !== null &&
    decimal(r["feeMost"]) !== null &&
    typeof r["expiresAt"] === "number" &&
    typeof r["signedAt"] === "number"
  );
}

function parseRecords(raw: string | null | undefined): TxRecord[] {
  if (raw === null || raw === undefined || raw === "") {
    return [];
  }
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isKept) : [];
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
