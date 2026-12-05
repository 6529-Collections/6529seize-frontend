import type { Hex } from "viem";
import {
  chainGateway,
  type ChainTxRead,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import {
  IN_BLOCK_PHASES,
  inBlockRecordOf,
  isSettledPhase,
  nextInBlock,
  type InBlockPhase,
  type InBlockRecord,
} from "./inBlock";

/**
 * Follows each waves write this browser sent from the block that took it
 * until its block is final (or a block refused it, or its time passed with
 * its block not kept). The records are kept in this browser's storage, so
 * a reload carries on following them. Only a write a block took is
 * followed: one whose page closed or reloaded while it was still on its
 * way to a block has no record here.
 */

const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const POLL_MS = 15_000;
/** Records read in one poll at most, the longest followed first. */
const READS_PER_POLL = 10;
/** A record no read settled is followed at least this long. */
const KEEP_MS = 2 * 60 * 60 * 1000;
/**
 * And until this long past its expiry: the chain's finalized time trails
 * the clock, so a write's time passes on the chain some minutes later.
 */
const PAST_EXPIRY_MS = 60 * 60 * 1000;
/** A refresh waits for final writes at most this long. */
const REFRESH_WAIT_MS = 30 * 60 * 1000;
/** Writes already final when they returned, remembered for their pages. */
const FINAL_AT_RETURN_KEPT = 50;

/** Told of each record whose phase moved, with the phase it left. */
type InBlockListener = (
  record: InBlockRecord,
  previous: InBlockRecord["phase"]
) => void;

const listeners = new Set<InBlockListener>();
const settledWaiters = new Set<() => void>();
const outcomeWaiters = new Map<
  string,
  ((phase: InBlockPhase | null) => void)[]
>();
const finalAtReturn: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let polling = false;

const isRecord = (value: unknown): value is InBlockRecord => {
  const item = value as Partial<InBlockRecord> | null;
  return (
    typeof item === "object" &&
    item !== null &&
    typeof item.txId === "string" &&
    typeof item.primaryType === "string" &&
    typeof item.expiresAt === "number" &&
    typeof item.height === "number" &&
    IN_BLOCK_PHASES.includes(item.phase as InBlockPhase) &&
    typeof item.seenAt === "number" &&
    typeof item.misses === "number" &&
    typeof item.lapses === "number"
  );
};

function load(nowMs: number): InBlockRecord[] {
  try {
    const parsed: unknown = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "[]"
    );
    // A time ahead of this clock (another clock, a changed one) counts
    // from now, so no record is followed for longer than it should be.
    return Array.isArray(parsed)
      ? parsed
          .filter(isRecord)
          .map((record) =>
            record.seenAt > nowMs ? { ...record, seenAt: nowMs } : record
          )
      : [];
  } catch {
    return [];
  }
}

function save(records: readonly InBlockRecord[]): void {
  try {
    if (records.length === 0) {
      globalThis.localStorage?.removeItem(STORAGE_KEY);
      return;
    }
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Storage blocked or full: this tab still follows what it holds.
  }
}

/** The records still followed, those of other tabs of this browser too. */
let held: InBlockRecord[] = [];

const keyOf = (txId: string): string => txId.toLowerCase();

const merge = (
  first: readonly InBlockRecord[],
  second: readonly InBlockRecord[]
): InBlockRecord[] => {
  const byId = new Map<string, InBlockRecord>();
  for (const record of [...first, ...second]) {
    if (!byId.has(keyOf(record.txId))) {
      byId.set(keyOf(record.txId), record);
    }
  }
  return [...byId.values()];
};

const isFollowed = (record: InBlockRecord, nowMs: number): boolean =>
  !isSettledPhase(record.phase) &&
  nowMs < Math.max(record.seenAt + KEEP_MS, record.expiresAt + PAST_EXPIRY_MS);

/** Whether a write followed here still waits for its block's finality. */
const anyInBlock = (): boolean =>
  held.some((record) => record.phase === "in_block");

function wakeWaiters(): void {
  if (!anyInBlock()) {
    for (const wake of [...settledWaiters]) {
      settledWaiters.delete(wake);
      wake();
    }
  }
  const followed = new Set(held.map((record) => keyOf(record.txId)));
  for (const [txId, waiters] of [...outcomeWaiters]) {
    if (!followed.has(txId)) {
      outcomeWaiters.delete(txId);
      for (const resolve of waiters) {
        resolve(null);
      }
    }
  }
}

function settle(record: InBlockRecord): void {
  const waiters = outcomeWaiters.get(keyOf(record.txId)) ?? [];
  outcomeWaiters.delete(keyOf(record.txId));
  for (const resolve of waiters) {
    resolve(record.phase);
  }
}

const readOrNull = async (txId: Hex): Promise<ChainTxRead | null> => {
  try {
    return await chainGateway.readTx(txId);
  } catch {
    return null;
  }
};

async function poll(): Promise<void> {
  timer = undefined;
  polling = true;
  try {
    const nowMs = Date.now();
    // Another tab may have moved a record on: its copy is the newer one.
    const start = merge(load(nowMs), held).filter((record) =>
      isFollowed(record, nowMs)
    );
    held = start;
    // The longest followed first; past READS_PER_POLL, the rest wait for
    // the next poll.
    const ordered = [...start].sort((a, b) => a.seenAt - b.seenAt);
    const moved: [InBlockRecord, InBlockRecord["phase"]][] = [];
    const next: InBlockRecord[] = [];
    for (const [index, record] of ordered.entries()) {
      const after =
        index < READS_PER_POLL
          ? nextInBlock(record, await readOrNull(record.txId))
          : record;
      if (after.phase !== record.phase) {
        moved.push([after, record.phase]);
      }
      if (!isSettledPhase(after.phase)) {
        next.push(after);
      }
    }
    const settled = new Set(
      moved
        .filter(([record]) => isSettledPhase(record.phase))
        .map(([record]) => keyOf(record.txId))
    );
    // Writes followed while this poll read, kept even when storage is
    // blocked and can't hand them back.
    const startKeys = new Set(start.map((record) => keyOf(record.txId)));
    const added = held.filter((record) => !startKeys.has(keyOf(record.txId)));
    const stored = load(nowMs).filter(
      (record) => !settled.has(keyOf(record.txId)) && isFollowed(record, nowMs)
    );
    held = merge(next, merge(added, stored));
    save(held);
    for (const [record, previous] of moved) {
      for (const listener of [...listeners]) {
        listener(record, previous);
      }
      if (isSettledPhase(record.phase)) {
        settle(record);
      }
    }
  } finally {
    polling = false;
    wakeWaiters();
    schedule();
  }
}

function schedule(): void {
  if (timer !== undefined || polling || held.length === 0) {
    return;
  }
  timer = setTimeout(() => {
    void poll();
  }, POLL_MS);
}

/**
 * Follows a write the 6529 Network put in a block: `status` the answer
 * that said so, `expiresAt` the draft's. Nothing is followed for a status
 * that names no block; one already final is remembered as final.
 */
export function followInBlock(
  txId: Hex,
  primaryType: string,
  expiresAt: number,
  status: ChainTxStatus
): void {
  const nowMs = Date.now();
  const record = inBlockRecordOf(txId, primaryType, expiresAt, status, nowMs);
  if (record === null) {
    return;
  }
  if (isSettledPhase(record.phase)) {
    finalAtReturn.push(keyOf(txId));
    finalAtReturn.splice(0, finalAtReturn.length - FINAL_AT_RETURN_KEPT);
    return;
  }
  held = merge([record], merge(load(nowMs), held));
  save(held);
  schedule();
}

/** Takes up the records a reload or another tab of this browser left. */
export function resumeInBlock(): void {
  const nowMs = Date.now();
  held = merge(held, load(nowMs)).filter((record) => isFollowed(record, nowMs));
  save(held);
  schedule();
}

/** Hears each record whose phase moves; returns the unsubscribe. */
export function subscribeInBlock(listener: InBlockListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Runs `run` again when a write whose block wasn't kept goes back into a
 * block, or final, after `run` ran without it: the refresh it stands for
 * may have read the write as it was before.
 */
function rearmOnReturn(run: () => void): void {
  if (!held.some((record) => record.phase === "waiting")) {
    return;
  }
  const stop = subscribeInBlock((record, previous) => {
    if (
      previous === "waiting" &&
      (record.phase === "in_block" || record.phase === "final")
    ) {
      stop();
      afterInBlockSettled(run);
      return;
    }
    if (!held.some((item) => item.phase === "waiting")) {
      stop();
    }
  });
}

/**
 * Runs `run` once no write followed in this browser still waits for its
 * block to be final: at once when none does. A write whose block wasn't
 * kept doesn't hold it back (and `run` runs again if it goes back into a
 * block), and it runs after REFRESH_WAIT_MS at the latest.
 */
export function afterInBlockSettled(run: () => void): void {
  const fire = () => {
    run();
    rearmOnReturn(run);
  };
  if (!anyInBlock()) {
    fire();
    return;
  }
  let done = false;
  let bound: ReturnType<typeof setTimeout> | undefined;
  const once = () => {
    if (done) {
      return;
    }
    done = true;
    settledWaiters.delete(once);
    clearTimeout(bound);
    fire();
  };
  bound = setTimeout(once, REFRESH_WAIT_MS);
  settledWaiters.add(once);
}

/**
 * Where a followed write ends: "final", "failed" or "lapsed"; "final" at
 * once for one already final when it returned; null when it isn't
 * followed (at once) or stops being followed without an end (its time to
 * follow ran out).
 */
export function inBlockOutcome(txId: Hex): Promise<InBlockPhase | null> {
  if (typeof txId !== "string") {
    return Promise.resolve(null);
  }
  if (finalAtReturn.includes(keyOf(txId))) {
    return Promise.resolve("final");
  }
  if (!held.some((record) => keyOf(record.txId) === keyOf(txId))) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const waiters = outcomeWaiters.get(keyOf(txId)) ?? [];
    waiters.push(resolve);
    outcomeWaiters.set(keyOf(txId), waiters);
  });
}
