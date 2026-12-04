import type { Hex } from "viem";
import {
  chainGateway,
  type ChainTxRead,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import {
  inBlockRecordOf,
  isSettledPhase,
  nextInBlock,
  type InBlockRecord,
} from "./inBlock";

/**
 * Follows each waves write this browser sent from the block that took it
 * until its block is final (or a block refused it, or its time passed with
 * its block not kept). The records are kept in this browser's storage, so
 * a reload carries on following them.
 */

const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
const POLL_MS = 15_000;
/** A record no read settled is dropped after this long. */
const KEEP_MS = 2 * 60 * 60 * 1000;

/** Told of each record whose phase moved, with the phase it left. */
type InBlockListener = (
  record: InBlockRecord,
  previous: InBlockRecord["phase"]
) => void;

const listeners = new Set<InBlockListener>();
const settledWaiters = new Set<() => void>();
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
    typeof item.phase === "string" &&
    typeof item.seenAt === "number" &&
    typeof item.misses === "number"
  );
};

function load(): InBlockRecord[] {
  try {
    const parsed: unknown = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "[]"
    );
    return Array.isArray(parsed) ? parsed.filter(isRecord) : [];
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

const merge = (
  stored: readonly InBlockRecord[],
  own: readonly InBlockRecord[]
): InBlockRecord[] => {
  const byId = new Map<string, InBlockRecord>();
  for (const record of [...stored, ...own]) {
    if (!byId.has(record.txId.toLowerCase())) {
      byId.set(record.txId.toLowerCase(), record);
    }
  }
  return [...byId.values()];
};

const isFollowed = (record: InBlockRecord, nowMs: number): boolean =>
  !isSettledPhase(record.phase) && nowMs - record.seenAt < KEEP_MS;

function wakeSettledWaiters(): void {
  if (held.length > 0) {
    return;
  }
  for (const wake of [...settledWaiters]) {
    settledWaiters.delete(wake);
    wake();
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
    held = merge(load(), held).filter((record) => isFollowed(record, nowMs));
    const moved: [InBlockRecord, InBlockRecord["phase"]][] = [];
    const next: InBlockRecord[] = [];
    for (const record of held) {
      const after = nextInBlock(record, await readOrNull(record.txId));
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
        .map(([record]) => record.txId.toLowerCase())
    );
    const stored = load().filter(
      (record) =>
        !settled.has(record.txId.toLowerCase()) && isFollowed(record, nowMs)
    );
    held = merge(next, stored);
    save(held);
    for (const [record, previous] of moved) {
      for (const listener of [...listeners]) {
        listener(record, previous);
      }
    }
  } finally {
    polling = false;
    wakeSettledWaiters();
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
 * that names no block, or one already final.
 */
export function followInBlock(
  txId: Hex,
  primaryType: string,
  expiresAt: number,
  status: ChainTxStatus
): void {
  const record = inBlockRecordOf(
    txId,
    primaryType,
    expiresAt,
    status,
    Date.now()
  );
  if (record === null || isSettledPhase(record.phase)) {
    return;
  }
  held = merge([record], merge(load(), held));
  save(held);
  schedule();
}

/** Takes up the records a reload or another tab of this browser left. */
export function resumeInBlock(): void {
  const nowMs = Date.now();
  held = merge(held, load()).filter((record) => isFollowed(record, nowMs));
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
 * Runs `run` once nothing this tab follows is still on its way to final:
 * at once when nothing is.
 */
export function afterInBlockSettled(run: () => void): void {
  if (held.length === 0) {
    run();
    return;
  }
  settledWaiters.add(run);
}
