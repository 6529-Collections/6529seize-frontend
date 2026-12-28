import type { Hex } from "viem";
import { isFinalStatus } from "@/lib/chain-identity/chainTx";
import type { ChainTxRead, ChainTxStatus } from "@/lib/chain-identity/gateway";
import type { InBlockWrite } from "./inBlockWords";
import { walletKey } from "./heldWrites";

export { isRefusedInBlock, walletKey } from "./heldWrites";

/**
 * Where a write a block took stands:
 * - "in_block": in a block, its result OK, not final yet;
 * - "final": its block is final;
 * - "failed": a block refused it (its fee was still charged);
 * - "waiting": the block it was in wasn't kept, and it can still go into a
 *   later one;
 * - "lapsed": the block it was in wasn't kept and its time to go into one
 *   has passed. 6529.io can't yet read whether a final block took it after
 *   all, so it never says it didn't go through.
 */
export type InBlockPhase =
  | "in_block"
  | "final"
  | "failed"
  | "waiting"
  | "lapsed";

export interface InBlockRecord {
  readonly txId: Hex;
  /** The write's typed-data type, e.g. VoteSet or SubmissionCreate. */
  readonly primaryType: string;
  /** The draft's expiresAt (ms): no block at or after it takes the write. */
  readonly expiresAt: number;
  /** Where a block last held it, or zero for a submitted rating awaiting its first block. */
  readonly height: number;
  readonly block: Hex | null;
  readonly phase: InBlockPhase;
  /**
   * The chain's result name, when a block refused it: with phase
   * "in_block", refused in a block not final yet (its fee isn't certain).
   */
  readonly resultName: string | null;
  /**
   * What the write is about on 6529.io, when the page that sent it says:
   * the wave for an entry, the drop for a vote.
   */
  readonly scope: string | null;
  /** A vote's amount, to show it until 6529.io's list has it. */
  readonly amount: number | null;
  /**
   * A vote's entry version, lowercase: an edit replaces the entry's
   * version while the drop keeps the first version's id, so a vote held
   * on the one replaced isn't the latest version's. Absent on a record
   * kept before this was.
   */
  readonly entry?: string;
  /**
   * How a notice names the write when its type alone doesn't say: null
   * for "Your change" (an identity change, or a REP or NIC rating, which
   * shares its type with wave REP). Absent: named by its type.
   */
  readonly write?: InBlockWrite | null;
  /**
   * The wallet that signed it, lowercase: its identity's pages hold and
   * show it, and no other identity's. Null when unknown (a record kept
   * before this was), which no page counts as its viewer's.
   */
  readonly wallet: string | null;
  /** When this page first saw it in a block (ms). */
  readonly seenAt: number;
  /**
   * Reads in a row that found no block holding it: two are needed before
   * the page says so, since nodes on either side of a new block can
   * answer differently for a moment.
   */
  readonly misses: number;
  /**
   * Of those, the last in a row that also found the write's time passed
   * (a not-found from a node whose finalized time is at or past expiresAt):
   * two are needed before the page says so.
   */
  readonly lapses: number;
}

/** Reads in a row that must find no block before the page says so. */
const MISSES_TO_SAY = 2;
/** Past-expiry not-founds in a row before the page says its time passed. */
const LAPSES_TO_SAY = 2;

/** Every phase, for checking a stored record. */
export const IN_BLOCK_PHASES: readonly InBlockPhase[] = [
  "in_block",
  "final",
  "failed",
  "waiting",
  "lapsed",
];

/** Phases after which nothing more is read. */
export const isSettledPhase = (phase: InBlockPhase): boolean =>
  phase === "final" || phase === "failed" || phase === "lapsed";

const heightOf = (status: ChainTxStatus): number | null =>
  typeof status.height === "number" && Number.isSafeInteger(status.height)
    ? status.height
    : null;

/** Refused in a block the node says isn't final: the refusal may not stand. */
const isRefusedNotFinal = (status: ChainTxStatus): boolean =>
  status.status === "failed" && status.final === false;

/** What a page can say about a write it follows, beside the chain's answer. */
export interface InBlockAbout {
  readonly scope?: string | null | undefined;
  readonly amount?: number | null | undefined;
  /** A vote's entry version. */
  readonly entry?: string | undefined;
  /** The wallet that signed it (the session key's wallet for a key). */
  readonly wallet?: string | null | undefined;
  /** How a notice names it, when its type alone doesn't say. */
  readonly write?: InBlockWrite | null | undefined;
}

/** The write a record follows: its id, typed-data type and expiry (ms). */
interface FollowedWrite {
  readonly txId: Hex;
  readonly primaryType: string;
  readonly expiresAt: number;
}

/**
 * The record for a write a block holds, from the status that said so;
 * null when the status names no block. A refusal in a block the node says
 * isn't final is followed too, until its block is final.
 */
export function inBlockRecordOf(
  { txId, primaryType, expiresAt }: FollowedWrite,
  status: ChainTxStatus,
  nowMs: number,
  about: InBlockAbout = {}
): InBlockRecord | null {
  const height = heightOf(status);
  const refusedNotFinal = isRefusedNotFinal(status);
  if (
    height === null ||
    (status.status !== "in_block" &&
      status.status !== "final" &&
      !refusedNotFinal)
  ) {
    return null;
  }
  return {
    txId,
    primaryType,
    expiresAt,
    height,
    block: status.block ?? null,
    phase: isFinalStatus(status) ? "final" : "in_block",
    resultName: refusedNotFinal ? (status.result?.name ?? null) : null,
    scope: about.scope ?? null,
    amount:
      typeof about.amount === "number" && Number.isFinite(about.amount)
        ? about.amount
        : null,
    wallet: walletKey(about.wallet),
    ...(typeof about.entry === "string"
      ? { entry: about.entry.toLowerCase() }
      : {}),
    ...(about.write === undefined ? {} : { write: about.write }),
    seenAt: nowMs,
    misses: 0,
    lapses: 0,
  };
}

/**
 * The record after one read of the transaction; `read` null when no node
 * answered (a network error, a busy gateway), which changes nothing.
 *
 * A node answers only from its own chain and pool, so its "pending" or
 * "not found" says the block wasn't kept only when its head has reached
 * the height where the write was seen; a node behind it changes nothing.
 * The write's time has passed only when that node's own finalized time is
 * at or past expiresAt.
 */
export function nextInBlock(
  record: InBlockRecord,
  read: ChainTxRead | null
): InBlockRecord {
  if (read === null || isSettledPhase(record.phase)) {
    return record;
  }
  const { tx, heights } = read;
  if (tx?.status === "failed" && !isRefusedNotFinal(tx)) {
    // With no word that its block isn't final, a refusal stands as today.
    return {
      ...record,
      phase: "failed",
      resultName: tx.result?.name ?? null,
    };
  }
  if (tx?.status === "failed") {
    // A refusal in a block the node says isn't final may not stand: it is
    // followed on, its fee not yet certain.
    return heldAgain(record, tx, tx.result?.name ?? null);
  }
  if (tx?.status === "in_block" || tx?.status === "final") {
    return heldAgain(record, tx, null);
  }
  return notHeld(record, tx, heights);
}

/**
 * The record when a block holds the write: in a block or final, or, with
 * `resultName`, refused in a block not final.
 */
function heldAgain(
  record: InBlockRecord,
  tx: ChainTxStatus,
  resultName: string | null
): InBlockRecord {
  const height = heightOf(tx);
  return height === null
    ? record
    : {
        ...record,
        phase: isFinalStatus(tx) ? "final" : "in_block",
        resultName,
        height,
        block: tx.block ?? record.block,
        misses: 0,
        lapses: 0,
      };
}

/** The record when a node answers that no block holds the write. */
function notHeld(
  record: InBlockRecord,
  tx: ChainTxStatus | null,
  heights: ChainTxRead["heights"]
): InBlockRecord {
  if (heights.headHeight === null || heights.headHeight < record.height) {
    return record;
  }
  const pastExpiry =
    tx === null &&
    heights.finalizedTime !== null &&
    heights.finalizedTime >= record.expiresAt;
  const misses = record.misses + 1;
  const lapses = pastExpiry ? record.lapses + 1 : 0;
  if (lapses >= LAPSES_TO_SAY) {
    return { ...record, misses, lapses, phase: "lapsed" };
  }
  if (misses < MISSES_TO_SAY) {
    return { ...record, misses, lapses };
  }
  // A refusal whose block wasn't kept no longer stands: the write can
  // still go into a later block, so it is held again.
  return { ...record, misses, lapses, phase: "waiting", resultName: null };
}
