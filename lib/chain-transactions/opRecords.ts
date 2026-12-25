import type { Hex } from "viem";

/**
 * What this browser keeps of a transaction it signed on a screen other
 * than Send and Claim (status.ts keeps those): the operation, the wallet
 * that signed, the identity it acted for, and the body as the wallet
 * signed it. The chain's read of a transaction (GET /v1/tx/{id}) gives
 * its state, block and fee in any browser; until it also gives what was
 * signed, those show only in the browser that signed it.
 */
export interface OpRecord {
  readonly txId: Hex;
  readonly kind: "op";
  /** The operation's name, as GET /v1/ops lists it. */
  readonly op: string;
  readonly opType: number;
  readonly opVersion: number;
  /** The signing wallet: the header's keyId, as an address. */
  readonly from: Hex;
  /** The identity it acts for; null when the wallet acts for itself. */
  readonly principal: Hex | null;
  /** The body the wallet signed, by its field names. */
  readonly body: Readonly<Record<string, unknown>>;
  /** The header's maxFee. */
  readonly feeMost: string;
  readonly sponsor?: Hex | null;
  readonly signedAt: number;
  /** The header's expiresAt. */
  readonly expiresAt: number;
  /** Its place in line went to another transaction. */
  readonly replaced?: boolean;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const decimal = (value: unknown): string | null => {
  const text = typeof value === "number" ? String(value) : value;
  return typeof text === "string" && /^\d{1,78}$/.test(text) ? text : null;
};

const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const ZERO_WORD = /^0x0{64}$/;

/** The signer's address from its keyId word (twelve zero bytes, then it). */
function addressOfWord(value: unknown): Hex | null {
  const word = typeof value === "string" ? value.toLowerCase() : "";
  return ADDRESS_WORD.test(word) ? `0x${word.slice(26)}` : null;
}

/** The header's principal: an identity's id, or null for the zero word. */
function principalOf(value: unknown): Hex | null | undefined {
  if (value === null || value === undefined) {
    return null;
  }
  const word = typeof value === "string" ? value.toLowerCase() : "";
  if (!WORD.test(word)) {
    return undefined;
  }
  return ZERO_WORD.test(word) ? null : (word as Hex);
}

/**
 * A record from the checked draft the wallet signed: the operation, its
 * header's signer, principal, fee limit and window, and its body. Null
 * where the draft doesn't hold one of them.
 */
export function signedOpRecord(
  signed: {
    readonly txId: Hex;
    readonly opType: number;
    readonly opName: string | null;
    readonly opVersion: number;
    readonly typedData: { readonly message: Readonly<Record<string, unknown>> };
  },
  also: { readonly signedAt: number; readonly sponsor?: Hex | null }
): OpRecord | null {
  const header = signed.typedData.message["header"];
  const body = signed.typedData.message["body"];
  if (!isRecord(header) || !isRecord(body) || signed.opName === null) {
    return null;
  }
  const from = addressOfWord(header["keyId"]);
  const principal = principalOf(header["principal"]);
  const feeMost = decimal(header["maxFee"]);
  const expiresAt = Number(decimal(header["expiresAt"]));
  if (
    from === null ||
    principal === undefined ||
    feeMost === null ||
    !Number.isSafeInteger(expiresAt)
  ) {
    return null;
  }
  return {
    txId: signed.txId.toLowerCase() as Hex,
    kind: "op",
    op: signed.opName,
    opType: signed.opType,
    opVersion: signed.opVersion,
    from,
    principal,
    body,
    feeMost,
    sponsor: decimal(header["feeMode"]) === "1" ? (also.sponsor ?? null) : null,
    signedAt: also.signedAt,
    expiresAt,
  };
}

const STORE = "6529.transactions.opRecords";
const KEEP = 50;
/** Told when this page changes the records; "storage" tells other tabs. */
const CHANGED = "6529:transactions-op-records";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** A record as this page writes it; anything else in the store is skipped. */
function isKept(r: unknown): r is OpRecord {
  return (
    isRecord(r) &&
    r["kind"] === "op" &&
    typeof r["txId"] === "string" &&
    WORD.test(r["txId"]) &&
    typeof r["op"] === "string" &&
    /^[A-Z0-9_]{1,64}$/.test(r["op"]) &&
    typeof r["opType"] === "number" &&
    typeof r["opVersion"] === "number" &&
    typeof r["from"] === "string" &&
    /^0x[0-9a-f]{40}$/.test(r["from"]) &&
    (r["principal"] === null ||
      (typeof r["principal"] === "string" && WORD.test(r["principal"]))) &&
    isRecord(r["body"]) &&
    decimal(r["feeMost"]) !== null &&
    typeof r["expiresAt"] === "number" &&
    typeof r["signedAt"] === "number"
  );
}

function parse(raw: string | null | undefined): OpRecord[] {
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
export const readOpRecords = (): OpRecord[] => parse(storage()?.getItem(STORE));

export const opRecordOf = (txId: string): OpRecord | null =>
  readOpRecords().find((r) => r.txId === txId.toLowerCase()) ?? null;

export function keepOpRecord(record: OpRecord): void {
  const store = storage();
  if (store === null) {
    return;
  }
  const rest = readOpRecords().filter((r) => r.txId !== record.txId);
  try {
    store.setItem(STORE, JSON.stringify([record, ...rest].slice(0, KEEP)));
  } catch {
    // A full or blocked store keeps no record; the transaction still goes.
  }
  globalThis.dispatchEvent(new Event(CHANGED));
}

/** Marks a kept record replaced: its place in line was taken. */
export function markOpReplaced(txId: string): void {
  const record = opRecordOf(txId);
  if (record !== null) {
    keepOpRecord({ ...record, replaced: true });
  }
}

/** For useSyncExternalStore: calls back when the records change. */
export function subscribeOpRecords(onChange: () => void): () => void {
  globalThis.addEventListener("storage", onChange);
  globalThis.addEventListener(CHANGED, onChange);
  return () => {
    globalThis.removeEventListener("storage", onChange);
    globalThis.removeEventListener(CHANGED, onChange);
  };
}

let snapshot: { raw: string | null; list: readonly OpRecord[] } = {
  raw: null,
  list: [],
};

/** For useSyncExternalStore: the same list until the store changes. */
export function opRecordsSnapshot(): readonly OpRecord[] {
  const raw = storage()?.getItem(STORE) ?? null;
  if (raw !== snapshot.raw) {
    snapshot = { raw, list: parse(raw) };
  }
  return snapshot.list;
}
