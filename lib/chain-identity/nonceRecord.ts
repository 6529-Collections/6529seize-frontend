import type { Hex } from "viem";
import type { ChainDraft, ChainDraftRequest } from "./gateway";

/**
 * The nonces this browser sent in each nonce namespace (principal, keyId,
 * nonceLane), each kept until its transaction's `expiresAt`, at most the
 * 16 highest: the pool's window.
 *
 * The gateway drafts with the head's next nonce and doesn't read its pool. A
 * second write drafted while the first is still held, or on a node a block
 * behind, gets the same nonce. Two versions of one nonce that neither beats
 * (this site never tips) make the nonce contested, and no block takes either
 * until they expire. Asking for the nonce after the last one sent puts the
 * second write behind the first instead.
 *
 * The list, not only the last nonce: a write that left the pool without a
 * block leaves a gap that the later ones wait behind, and the next draft
 * fills it (`nextNonce` in nonceWrites.ts).
 *
 * The chain keeps a shared account's namespace as (account, 0,
 * nonceLane), whoever signs. These records are kept by the signing key, so
 * two keys writing for one shared account don't see each other's nonces
 * here.
 */

const STORAGE_KEY = "6529.chainIdentity.sentNonces.v1";
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const DECIMAL = /^\d+$/;
/** The most nonces kept per namespace: the pool's window (nonceWindow). */
const KEPT = 16;

/**
 * A sent transaction's nonce, its txId, the end of its window, and when the
 * gateway took it: null when the submit got no answer.
 */
interface SentNonce {
  readonly nonce: bigint;
  readonly txId: Hex;
  readonly expiresAt: number;
  readonly sentAt: number | null;
}

/**
 * A kept nonce as stored. `recordedAt` is when this browser kept it, after
 * the submit, answered or not; `sentAt` is when the gateway took it.
 */
interface StoredNonce {
  readonly nonce: string;
  readonly txId: Hex;
  readonly expiresAt: number;
  readonly recordedAt?: number;
  readonly sentAt?: number;
}

type Records = Readonly<Record<string, readonly StoredNonce[]>>;

/**
 * This tab's copy. localStorage shares the records with the browser's other
 * tabs; once it fails, this copy is all there is.
 */
let memory: Records = {};
let storageFails = false;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isStoredNonce = (value: unknown): value is StoredNonce =>
  isRecord(value) &&
  typeof value["nonce"] === "string" &&
  DECIMAL.test(value["nonce"]) &&
  typeof value["txId"] === "string" &&
  typeof value["expiresAt"] === "number" &&
  (value["recordedAt"] === undefined ||
    typeof value["recordedAt"] === "number") &&
  (value["sentAt"] === undefined || typeof value["sentAt"] === "number");

const namespaceKey = (principal: string, keyId: string, lane: string): string =>
  `${principal.toLowerCase()}:${keyId.toLowerCase()}:${lane}`;

const text = (value: unknown): string | null =>
  typeof value === "string" || typeof value === "number" ? String(value) : null;

function parse(raw: string | null): Records {
  const parsed: unknown = JSON.parse(raw ?? "null");
  if (!isRecord(parsed)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(parsed).map(([key, list]) => [
      key,
      Array.isArray(list) ? list.filter(isStoredNonce) : [],
    ])
  );
}

function load(): Records {
  if (storageFails) {
    return memory;
  }
  try {
    return parse(globalThis.localStorage.getItem(STORAGE_KEY));
  } catch {
    storageFails = true;
    return memory;
  }
}

function save(records: Records): void {
  memory = records;
  if (storageFails) {
    return;
  }
  try {
    if (Object.keys(records).length === 0) {
      globalThis.localStorage.removeItem(STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    }
  } catch {
    storageFails = true;
  }
}

/** The records whose window is still open, without empty namespaces. */
function live(records: Records, nowMs: number): Record<string, StoredNonce[]> {
  const kept: Record<string, StoredNonce[]> = {};
  for (const [key, list] of Object.entries(records)) {
    const open = list.filter((sent) => sent.expiresAt > nowMs);
    if (open.length > 0) {
      kept[key] = open;
    }
  }
  return kept;
}

const highestFirst = (a: StoredNonce, b: StoredNonce): number => {
  const diff = BigInt(b.nonce) - BigInt(a.nonce);
  if (diff === 0n) {
    return 0;
  }
  return diff > 0n ? 1 : -1;
};

/**
 * A request's nonce namespace, as the draft's header will name it; null
 * when the request names no key.
 */
export function namespaceOf(request: ChainDraftRequest): string | null {
  const keyType = request.keyType ?? 1;
  let keyId: string | undefined;
  if (keyType === 2) {
    keyId = request.keyId;
  } else if (request.signer !== undefined) {
    keyId = `0x${request.signer.slice(2).toLowerCase().padStart(64, "0")}`;
  }
  if (keyId === undefined) {
    return null;
  }
  return namespaceKey(
    request.principal ?? ZERO_WORD,
    keyId,
    String(request.nonceLane ?? 0)
  );
}

/** A draft's namespace, nonce and window end, from its signed header. */
function draftNonce(
  draft: ChainDraft
): { readonly key: string; readonly sent: StoredNonce } | null {
  const header = draft.typedData.message["header"];
  if (!isRecord(header)) {
    return null;
  }
  const principal = text(header["principal"]);
  const keyId = text(header["keyId"]);
  const nonce = text(header["nonce"]);
  const expiresAt = Number(text(header["expiresAt"]));
  if (
    principal === null ||
    keyId === null ||
    nonce === null ||
    !DECIMAL.test(nonce) ||
    !Number.isSafeInteger(expiresAt)
  ) {
    return null;
  }
  return {
    key: namespaceKey(principal, keyId, text(header["nonceLane"]) ?? "0"),
    sent: { nonce, txId: draft.txId, expiresAt },
  };
}

/**
 * What this browser sent in the request's namespace whose window is still
 * open, highest nonce first.
 */
export function sentIn(
  request: ChainDraftRequest,
  nowMs: number = Date.now()
): SentNonce[] {
  const key = namespaceOf(request);
  if (key === null) {
    return [];
  }
  return (live(load(), nowMs)[key] ?? []).sort(highestFirst).map((sent) => ({
    nonce: BigInt(sent.nonce),
    txId: sent.txId,
    expiresAt: sent.expiresAt,
    sentAt: sent.sentAt ?? null,
  }));
}

/**
 * Keeps a sent draft's nonce for the next draft in its namespace, with the
 * time the gateway took it when `taken`. A sent draft with a nonce already
 * kept takes its place.
 */
export function rememberSent(
  draft: ChainDraft,
  taken: boolean,
  nowMs: number = Date.now()
): void {
  const sent = draftNonce(draft);
  if (sent === null || sent.sent.expiresAt <= nowMs) {
    return;
  }
  const records = live(load(), nowMs);
  const others = (records[sent.key] ?? []).filter(
    (kept) => kept.nonce !== sent.sent.nonce
  );
  const kept = taken
    ? { ...sent.sent, recordedAt: nowMs, sentAt: nowMs }
    : { ...sent.sent, recordedAt: nowMs };
  records[sent.key] = [kept, ...others].sort(highestFirst).slice(0, KEPT);
  save(records);
}

/**
 * Whether this browser sent another write with the draft's nonce after
 * `sinceMs`, the time the draft was asked for, whether or not its submit
 * got an answer. The draft would then contest that nonce: neither would go
 * in.
 */
export function takenAfter(
  draft: ChainDraft,
  sinceMs: number,
  nowMs: number = Date.now()
): boolean {
  const mine = draftNonce(draft);
  if (mine === null) {
    return false;
  }
  return (live(load(), nowMs)[mine.key] ?? []).some((sent) => {
    const keptAt = sent.recordedAt ?? sent.sentAt;
    return (
      sent.nonce === mine.sent.nonce &&
      sent.txId.toLowerCase() !== draft.txId.toLowerCase() &&
      keptAt !== undefined &&
      keptAt > sinceMs
    );
  });
}

/**
 * Drops the namespace's nonces below `nonce`: the chain is past every one
 * below it, because a block holds the one at `nonce` or the chain refused
 * the one before it.
 */
export function keepSentFrom(request: ChainDraftRequest, nonce: bigint): void {
  const key = namespaceOf(request);
  const records = live(load(), Date.now());
  const list = key === null ? undefined : records[key];
  if (key === null || list === undefined) {
    return;
  }
  const kept = list.filter((sent) => BigInt(sent.nonce) >= nonce);
  if (kept.length === 0) {
    delete records[key];
  } else {
    records[key] = kept;
  }
  save(records);
}

/** Drops the records of a namespace: what they say no longer holds. */
export function forgetSent(request: ChainDraftRequest): void {
  const key = namespaceOf(request);
  if (key === null) {
    return;
  }
  const records = live(load(), Date.now());
  if (key in records) {
    delete records[key];
    save(records);
  }
}
