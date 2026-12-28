import { walletKey, type RecentVote } from "./heldWrites";
import type { InBlockRecord } from "./inBlock";

/**
 * The longest a final vote is kept when no list shows it: the index reads
 * final blocks about once a minute, so a list has it well within this. A
 * vote only ever cleared by a list at its amount (one changed from another
 * device, or reduced by the chain after a credit change) stays no longer.
 */
const KEPT_MS = 10 * 60 * 1000;

/** The final votes kept, shared by this browser's tabs and kept on reload. */
const KEPT_KEY = "6529.chainWaves.keptVotes.v1";

/**
 * A final vote kept until 6529.io's lists show it: one per wallet and drop,
 * the newest, so an older vote never comes back after a newer one clears.
 */
export interface KeptVote extends RecentVote {
  readonly txId: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isKeptVote = (value: unknown): value is KeptVote =>
  isRecord(value) &&
  typeof value["txId"] === "string" &&
  typeof value["dropId"] === "string" &&
  typeof value["amount"] === "number" &&
  typeof value["seenAt"] === "number" &&
  typeof value["until"] === "number" &&
  (value["wallet"] === null || typeof value["wallet"] === "string");

/**
 * The kept votes in storage still within their time; `fallback` when
 * storage can't be read.
 */
export function readKept(
  nowMs: number,
  fallback: readonly KeptVote[]
): KeptVote[] {
  try {
    const parsed: unknown = JSON.parse(
      globalThis.localStorage.getItem(KEPT_KEY) ?? "[]"
    );
    return (Array.isArray(parsed) ? parsed : [])
      .filter(isKeptVote)
      .filter((vote) => vote.until > nowMs);
  } catch {
    return fallback.filter((vote) => vote.until > nowMs);
  }
}

export function writeKept(votes: readonly KeptVote[]): void {
  try {
    if (votes.length === 0) {
      globalThis.localStorage.removeItem(KEPT_KEY);
    } else {
      globalThis.localStorage.setItem(KEPT_KEY, JSON.stringify(votes));
    }
  } catch {
    // Blocked storage: this tab keeps its own until it closes.
  }
}

/** A final vote replaces only an older vote on the same drop by this wallet. */
export function keepFinalVote(
  record: InBlockRecord,
  fallback: readonly KeptVote[]
): KeptVote[] | null {
  if (
    record.phase !== "final" ||
    record.primaryType !== "VoteSet" ||
    record.scope === null ||
    record.amount === null
  ) {
    return null;
  }
  const nowMs = Date.now();
  const stored = readKept(nowMs, fallback);
  const sameDrop = (vote: KeptVote) =>
    vote.dropId === record.scope &&
    walletKey(vote.wallet) === walletKey(record.wallet);
  if (
    stored.some(
      (vote) =>
        vote.txId === record.txId ||
        (sameDrop(vote) && vote.seenAt > record.seenAt)
    )
  ) {
    return null;
  }
  const kept = [
    ...stored.filter((vote) => !sameDrop(vote)),
    {
      txId: record.txId,
      dropId: record.scope,
      amount: record.amount,
      seenAt: record.seenAt,
      until: nowMs + KEPT_MS,
      wallet: record.wallet,
    },
  ];
  writeKept(kept);
  return kept;
}

type VoteListener = (record: InBlockRecord) => void;
const listeners = new Set<VoteListener>();

export function subscribeReturnedVotes(listener: VoteListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * A vote already final on first receipt never changes phase. Let the
 * live overlay retain it, including its in-memory fallback. If the overlay
 * has not loaded yet, save it synchronously before this page can close.
 */
export function keepReturnedVote(record: InBlockRecord): void {
  if (record.primaryType !== "VoteSet" || record.wallet === null) {
    return;
  }
  if (listeners.size === 0) {
    keepFinalVote(record, []);
    return;
  }
  for (const listener of listeners) {
    listener(record);
  }
}
