import type { Hex } from "viem";
import type { ChainTxRead, ChainTxStatus } from "@/lib/chain-identity/gateway";

/**
 * A waves write after a block took it: shown done at once, with a note
 * until its block is final, as wallets show a transaction. The words are
 * the 6529 Network's own, the same in its validator app; none says final
 * before the chain does.
 */
export const IN_BLOCK_WORDS = {
  done: "Done",
  finalSoon: "Final in a few minutes",
  waiting: "Waiting for a block",
  notKeptUntil: (time: string) =>
    `The block it was in wasn't kept. It can still go into a later block until ${time}.`,
  /** Once the clock is past its expiry, before the chain's time is. */
  notKept: "The block it was in wasn't kept.",
  notKeptLapsed:
    "The block it was in wasn't kept. Check whether it appears in the wave before you send it again.",
} as const;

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
  /** Where a block last held it. */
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

/** In a final block, by its status or the node's `final` beside it. */
const isFinalStatus = (status: ChainTxStatus): boolean =>
  status.status === "final" ||
  (status.status === "in_block" && status.final === true);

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
}

/**
 * The record for a write a block holds, from the status that said so;
 * null when the status names no block. A refusal in a block the node says
 * isn't final is followed too, until its block is final.
 */
export function inBlockRecordOf(
  txId: Hex,
  primaryType: string,
  expiresAt: number,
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
  if (tx?.status === "failed") {
    // A refusal in a block the node says isn't final may not stand: it is
    // followed on, its fee not yet certain. With no word on finality, it
    // stands as today.
    if (isRefusedNotFinal(tx)) {
      const height = heightOf(tx);
      return height === null
        ? record
        : {
            ...record,
            phase: "in_block",
            resultName: tx.result?.name ?? null,
            height,
            block: tx.block ?? record.block,
            misses: 0,
            lapses: 0,
          };
    }
    return {
      ...record,
      phase: "failed",
      resultName: tx.result?.name ?? null,
    };
  }
  if (tx?.status === "in_block" || tx?.status === "final") {
    const height = heightOf(tx);
    return height === null
      ? record
      : {
          ...record,
          phase: isFinalStatus(tx) ? "final" : "in_block",
          resultName: null,
          height,
          block: tx.block ?? record.block,
          misses: 0,
          lapses: 0,
        };
  }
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
  return { ...record, misses, lapses, phase: "waiting" };
}
