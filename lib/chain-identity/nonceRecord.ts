import type { Hex } from "viem";
import type { ChainDraft, ChainDraftRequest } from "./gateway";

/**
 * The last nonce this browser sent in each nonce namespace (principal, key,
 * lane), kept until that transaction's `expiresAt`.
 *
 * The gateway drafts with the head's next nonce and doesn't read its pool. A
 * second write drafted while the first is still held, or on a node a block
 * behind, gets the same nonce. Two versions of one nonce that neither beats
 * (this site never tips) make the nonce contested, and no block takes either
 * until they expire. Asking for the nonce after the last one sent puts the
 * second write behind the first instead.
 */

const STORAGE_KEY = "6529.chainIdentity.lastNonce.v1";
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const DECIMAL = /^\d+$/;

interface SentNonce {
  readonly nonce: string;
  readonly txId: Hex;
  readonly expiresAt: number;
}

/** This tab's records; storage shares them with the browser's other tabs. */
const memory = new Map<string, SentNonce>();

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isSentNonce = (value: unknown): value is SentNonce =>
  isRecord(value) &&
  typeof value["nonce"] === "string" &&
  DECIMAL.test(value["nonce"]) &&
  typeof value["txId"] === "string" &&
  typeof value["expiresAt"] === "number";

const namespaceKey = (principal: string, keyId: string, lane: string): string =>
  `${principal.toLowerCase()}:${keyId.toLowerCase()}:${lane}`;

const text = (value: unknown): string | null =>
  typeof value === "string" || typeof value === "number" ? String(value) : null;

function readStored(): Record<string, SentNonce> {
  try {
    const parsed: unknown = JSON.parse(
      globalThis.localStorage.getItem(STORAGE_KEY) ?? "null"
    );
    if (!isRecord(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(([, value]) => isSentNonce(value))
    ) as Record<string, SentNonce>;
  } catch {
    return {};
  }
}

function writeStored(records: Readonly<Record<string, SentNonce>>): void {
  try {
    if (Object.keys(records).length === 0) {
      globalThis.localStorage.removeItem(STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    }
  } catch {
    // Storage blocked or full: this tab still keeps its own records.
  }
}

const alive = (
  record: SentNonce | undefined,
  nowMs: number
): record is SentNonce => record !== undefined && record.expiresAt > nowMs;

/** The later of two live records: the one with the higher nonce. */
function later(
  a: SentNonce | undefined,
  b: SentNonce | undefined,
  nowMs: number
): SentNonce | null {
  const liveA = alive(a, nowMs) ? a : null;
  const liveB = alive(b, nowMs) ? b : null;
  if (liveA === null || liveB === null) {
    return liveA ?? liveB;
  }
  return BigInt(liveB.nonce) > BigInt(liveA.nonce) ? liveB : liveA;
}

/** A request's namespace, as the draft's header will name it. */
function requestNamespace(request: ChainDraftRequest): string | null {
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
): { readonly key: string; readonly record: SentNonce } | null {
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
    record: { nonce, txId: draft.txId, expiresAt },
  };
}

/**
 * The last transaction this browser sent in the request's namespace while
 * its window is open: the nonce to draft after, and its txId.
 */
export function lastSentFor(
  request: ChainDraftRequest,
  nowMs: number = Date.now()
): { readonly nonce: bigint; readonly txId: Hex } | null {
  const key = requestNamespace(request);
  if (key === null) {
    return null;
  }
  const record = later(memory.get(key), readStored()[key], nowMs);
  return record === null
    ? null
    : { nonce: BigInt(record.nonce), txId: record.txId };
}

/** Keeps a sent draft's nonce for the next draft in its namespace. */
export function rememberSent(draft: ChainDraft, nowMs: number = Date.now()) {
  const sent = draftNonce(draft);
  if (sent === null || !alive(sent.record, nowMs)) {
    return;
  }
  const stored = readStored();
  const kept = later(
    later(memory.get(sent.key), stored[sent.key], nowMs) ?? undefined,
    sent.record,
    nowMs
  );
  if (kept === null) {
    return;
  }
  memory.set(sent.key, kept);
  const next = Object.fromEntries(
    Object.entries(stored).filter(([, record]) => alive(record, nowMs))
  );
  next[sent.key] = kept;
  writeStored(next);
}

/** Drops the record of a namespace: what it says no longer holds. */
export function forgetSent(request: ChainDraftRequest): void {
  const key = requestNamespace(request);
  if (key === null) {
    return;
  }
  memory.delete(key);
  const stored = readStored();
  if (key in stored) {
    delete stored[key];
    writeStored(stored);
  }
}
