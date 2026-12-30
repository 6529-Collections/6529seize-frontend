import type { Hex } from "viem";
import {
  chainGateway,
  type ChainTxRead,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import {
  IN_BLOCK_PHASES,
  inBlockRecordOf,
  isRefusedInBlock,
  isSettledPhase,
  nextInBlock,
  walletKey,
  type InBlockAbout,
  type InBlockPhase,
  type InBlockRecord,
} from "./inBlock";
import { keepReturnedVote } from "./voteOverlayStorage";

/**
 * Follows each waves write this browser sent from the block that took it
 * until its block is final (or a block refused it, or its time passed with
 * its block not kept). The records are kept in this browser's storage, so
 * a reload carries on following them. Profile ratings are saved as soon
 * as submitted, before their first block, to prevent duplicate ratings.
 *
 * Across the tabs of this browser, one tab reads at a time (the visible
 * one, when one is), and tells the others each move through storage, so
 * a move is told once and every tab hears it.
 */

const STORAGE_KEY = "6529.chainWaves.inBlock.v1";
/** Which tab reads, until when, and whether that tab is visible. */
const LEASE_KEY = "6529.chainWaves.inBlock.lease.v1";
/** The moves the reading tab saw, for the other tabs. */
const MOVES_KEY = "6529.chainWaves.inBlock.moves.v1";
const POLL_MS = 15_000;
/** A reading tab that stops renewing hands over after this long. */
const LEASE_MS = 3 * POLL_MS;
/** Records read in one poll at most; the least recently read go first. */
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

/**
 * Told of each record that moved (its phase changed, or a block not final
 * refused it), with the phase it left; `local` when this tab saw the move,
 * false when another tab of this browser did (that tab tells the sender);
 * `wasRefused` when it left a refusal in a block not final.
 */
type InBlockListener = (
  record: InBlockRecord,
  previous: InBlockRecord["phase"],
  local: boolean,
  wasRefused: boolean
) => void;

/** A record that moved, the phase it left, and whether it was refused. */
type InBlockMove = readonly [InBlockRecord, InBlockRecord["phase"], boolean];

/**
 * Whether a read moved a record on: its phase changed, a block not final
 * refused it, or a block took it OK after such a refusal.
 */
const hasMoved = (before: InBlockRecord, after: InBlockRecord): boolean =>
  after.phase !== before.phase ||
  isRefusedInBlock(before) !== isRefusedInBlock(after);

const TAB_ID = `${Date.now().toString(36)}-${Math.random()
  .toString(36)
  .slice(2)}`;

const listeners = new Set<InBlockListener>();
const changeListeners = new Set<() => void>();
const settledWaiters = new Set<() => void>();
const rearmStops = new Set<() => void>();
const outcomeWaiters = new Map<
  string,
  ((phase: InBlockPhase | null) => void)[]
>();
const finalAtReturn: string[] = [];
/** When this tab last read each record, for rotating the reads. */
const lastRead = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | undefined;
let polling = false;
let movesSeq = 0;
let storageHeard = false;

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

/** A record as stored, with the fields later versions added filled in. */
const withDefaults = (record: InBlockRecord, nowMs: number): InBlockRecord => ({
  ...record,
  scope: typeof record.scope === "string" ? record.scope : null,
  amount: typeof record.amount === "number" ? record.amount : null,
  wallet: walletKey(record.wallet),
  // A time ahead of this clock (another clock, a changed one) counts from
  // now, so no record is followed for longer than it should be.
  seenAt: Math.min(record.seenAt, nowMs),
});

const readJson = (key: string): unknown => {
  try {
    return JSON.parse(globalThis.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

const writeJson = (key: string, value: unknown): boolean => {
  try {
    if (value === null) {
      globalThis.localStorage.removeItem(key);
    } else {
      globalThis.localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    // Storage blocked or full: this tab still follows what it holds.
    return false;
  }
};

function load(nowMs: number): InBlockRecord[] {
  const parsed = readJson(STORAGE_KEY);
  return Array.isArray(parsed)
    ? parsed.filter(isRecord).map((record) => withDefaults(record, nowMs))
    : [];
}

/** Whether the last save reached storage: then storage holds every record. */
let storageHoldsAll = false;

function save(records: readonly InBlockRecord[]): void {
  storageHoldsAll = writeJson(
    STORAGE_KEY,
    records.length === 0 ? null : records
  );
}

/** The records still followed, those of other tabs of this browser too. */
let held: InBlockRecord[] = [];
/** The writes this tab followed itself, until they settle. */
const ownWrites = new Set<string>();
/** The moves messages already heard, by tab and number. */
const heardMoves = new Set<string>();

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

const isVisible = (): boolean =>
  typeof document === "undefined" || document.visibilityState === "visible";

interface Lease {
  readonly tab: string;
  readonly until: number;
  readonly visible: boolean;
}

/**
 * Whether this tab reads now: it holds the lease, or takes it when no tab
 * holds it, the holder stopped renewing, or the holder is hidden and this
 * tab is visible. With storage blocked, every tab reads for itself.
 */
function holdLease(nowMs: number): boolean {
  const lease = readJson(LEASE_KEY) as Partial<Lease> | null;
  const free =
    lease === null ||
    typeof lease.tab !== "string" ||
    typeof lease.until !== "number" ||
    lease.tab === TAB_ID ||
    lease.until < nowMs ||
    (lease.visible === false && isVisible());
  if (!free) {
    return false;
  }
  const mine: Lease = {
    tab: TAB_ID,
    until: nowMs + LEASE_MS,
    visible: isVisible(),
  };
  if (!writeJson(LEASE_KEY, mine)) {
    return true;
  }
  return (readJson(LEASE_KEY) as Partial<Lease> | null)?.tab === TAB_ID;
}

const holdsLease = (): boolean =>
  (readJson(LEASE_KEY) as Partial<Lease> | null)?.tab === TAB_ID;

/** Hands the reading over at once when this tab goes away. */
function releaseLease(): void {
  if (holdsLease()) {
    writeJson(LEASE_KEY, null);
  }
}

/**
 * Says at once when the reading tab is hidden or shown again, so a visible
 * tab takes the reading (and its notices) over without waiting.
 */
function onVisibility(): void {
  if (held.length > 0 && holdsLease()) {
    holdLease(Date.now());
  }
}

function emitChange(): void {
  for (const listener of [...changeListeners]) {
    listener();
  }
}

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
  // A write followed no more, settled or past its time, resolves its
  // waiters; a refresh waiting on writes whose block wasn't kept stops
  // listening once none is left, at the time limit too.
  const followed = new Set(held.map((record) => keyOf(record.txId)));
  for (const [txId, waiters] of [...outcomeWaiters]) {
    if (!followed.has(txId)) {
      outcomeWaiters.delete(txId);
      for (const resolve of waiters) {
        resolve(null);
      }
    }
  }
  if (!held.some((record) => record.phase === "waiting")) {
    for (const stop of [...rearmStops]) {
      stop();
    }
  }
}

function settle(record: InBlockRecord): void {
  ownWrites.delete(keyOf(record.txId));
  const waiters = outcomeWaiters.get(keyOf(record.txId)) ?? [];
  outcomeWaiters.delete(keyOf(record.txId));
  for (const resolve of waiters) {
    resolve(record.phase);
  }
}

/** Tells this tab's listeners of the moves, and settles their waiters. */
function announce(moved: readonly InBlockMove[], local: boolean): void {
  for (const [record, previous, wasRefused] of moved) {
    for (const listener of [...listeners]) {
      listener(record, previous, local, wasRefused);
    }
    if (isSettledPhase(record.phase)) {
      settle(record);
    }
  }
}

const readOrNull = async (txId: Hex): Promise<ChainTxRead | null> => {
  try {
    return await chainGateway.readTx(txId);
  } catch {
    return null;
  }
};

/**
 * Reads the first READS_PER_POLL records, renewing the lease before each
 * read so slow reads can't let it run out while this tab still reads;
 * the moves, the records still followed, and whether the lease was lost.
 */
async function readRecords(ordered: readonly InBlockRecord[]): Promise<{
  moved: InBlockMove[];
  next: InBlockRecord[];
  leaseLost: boolean;
}> {
  const moved: InBlockMove[] = [];
  const next: InBlockRecord[] = [];
  let leaseLost = false;
  for (const [index, record] of ordered.entries()) {
    let after = record;
    if (index < READS_PER_POLL && !leaseLost) {
      leaseLost = !holdLease(Date.now());
    }
    if (index < READS_PER_POLL && !leaseLost) {
      after = nextInBlock(record, await readOrNull(record.txId));
      lastRead.set(keyOf(record.txId), Date.now());
    }
    if (hasMoved(record, after)) {
      moved.push([after, record.phase, isRefusedInBlock(record)]);
    }
    if (!isSettledPhase(after.phase)) {
      next.push(after);
    }
  }
  return { moved, next, leaseLost };
}

async function poll(): Promise<void> {
  timer = undefined;
  polling = true;
  try {
    const nowMs = Date.now();
    if (!holdLease(nowMs)) {
      // Another tab reads and keeps the storage; it tells this one each
      // move, so what it settled isn't taken up again here.
      held = takeStored(nowMs);
      return;
    }
    // Another tab may have moved a record on: its copy is the newer one.
    const start = merge(load(nowMs), held).filter((record) =>
      isFollowed(record, nowMs)
    );
    held = start;
    // The least recently read first, so no write waits behind others;
    // past READS_PER_POLL, the rest wait for the next poll.
    const ordered = start
      .filter((record) => !foreground.has(keyOf(record.txId)))
      .sort(
        (a, b) =>
          (lastRead.get(keyOf(a.txId)) ?? 0) -
            (lastRead.get(keyOf(b.txId)) ?? 0) || a.seenAt - b.seenAt
      );
    const { moved, next, leaseLost } = await readRecords(ordered);
    if (leaseLost || !holdLease(Date.now())) {
      // Another tab took the reading over meanwhile (this one was hidden,
      // or slow): it reads these writes and tells each move, so nothing
      // read here is kept or told.
      held = takeStored(nowMs);
      return;
    }
    const settled = new Set(
      moved
        .filter(([record]) => isSettledPhase(record.phase))
        .map(([record]) => keyOf(record.txId))
    );
    // Writes followed while this poll read, kept even when storage is
    // blocked and can't hand them back.
    const startKeys = new Set(ordered.map((record) => keyOf(record.txId)));
    const added = held.filter((record) => !startKeys.has(keyOf(record.txId)));
    const stored = load(nowMs).filter(
      (record) => !settled.has(keyOf(record.txId)) && isFollowed(record, nowMs)
    );
    held = merge(next, merge(added, stored));
    for (const key of [...lastRead.keys()]) {
      if (!held.some((record) => keyOf(record.txId) === key)) {
        lastRead.delete(key);
      }
    }
    // The moves go out before the records, so another tab hears a write
    // settled before it finds it gone from storage.
    if (moved.length > 0) {
      movesSeq += 1;
      writeJson(MOVES_KEY, {
        tab: TAB_ID,
        seq: movesSeq,
        at: Date.now(),
        moves: moved.map(([record, previous, wasRefused]) => ({
          record,
          previous,
          wasRefused,
        })),
      });
    }
    save(held);
    announce(moved, true);
  } finally {
    polling = false;
    wakeWaiters();
    emitChange();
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

/** Hears the records and moves another tab of this browser wrote. */
function onStorage(event: StorageEvent): void {
  const nowMs = Date.now();
  if (event.key === STORAGE_KEY) {
    // The tab that wrote it keeps the storage: what it removed is settled,
    // or, for this tab's own writes, lost to a save that crossed this
    // tab's and put back.
    held = takeStored(nowMs);
    emitChange();
    schedule();
    return;
  }
  if (event.key !== MOVES_KEY || event.newValue === null) {
    return;
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(event.newValue);
  } catch {
    return;
  }
  hearMoves(parsed, nowMs);
}

/**
 * Takes in a moves message another tab wrote, once: the moved records
 * replace this tab's copies, and this tab's listeners hear each move.
 */
function hearMoves(parsed: unknown, nowMs: number): void {
  const message = parsed as {
    readonly tab?: unknown;
    readonly seq?: unknown;
    readonly moves?: unknown;
  } | null;
  if (
    message === null ||
    typeof message !== "object" ||
    message.tab === TAB_ID ||
    !Array.isArray(message.moves)
  ) {
    return;
  }
  const heardKey = `${String(message.tab)}:${String(message.seq)}`;
  if (heardMoves.has(heardKey)) {
    return;
  }
  heardMoves.add(heardKey);
  if (heardMoves.size > 100) {
    heardMoves.delete(heardMoves.values().next().value as string);
  }
  const moved: InBlockMove[] = [];
  for (const item of message.moves as readonly unknown[]) {
    const move = item as {
      readonly record?: unknown;
      readonly previous?: unknown;
      readonly wasRefused?: unknown;
    };
    if (
      isRecord(move.record) &&
      IN_BLOCK_PHASES.includes(move.previous as InBlockPhase)
    ) {
      moved.push([
        withDefaults(move.record, nowMs),
        move.previous as InBlockPhase,
        move.wasRefused === true,
      ]);
    }
  }
  const byKey = new Map(moved.map(([record]) => [keyOf(record.txId), record]));
  held = held
    .map((record) => byKey.get(keyOf(record.txId)) ?? record)
    .filter((record) => isFollowed(record, nowMs));
  announce(moved, false);
  wakeWaiters();
  emitChange();
}

/**
 * The stored records still followed, after the moves message in storage
 * (a tab may find a write gone before it hears that write settled), with
 * this tab's own writes the list lacks put back: a save that crossed this
 * tab's can drop one, and only a move settles it.
 */
function takeStored(nowMs: number): InBlockRecord[] {
  // Only a message from the last lease: an older one (another page's,
  // another day's) says nothing about what storage lacks now.
  const stored = readJson(MOVES_KEY) as { readonly at?: unknown } | null;
  if (
    typeof stored?.at === "number" &&
    nowMs - stored.at <= LEASE_MS &&
    stored.at <= nowMs
  ) {
    hearMoves(stored, nowMs);
  }
  const fromStorage = load(nowMs).filter((record) => isFollowed(record, nowMs));
  const keys = new Set(fromStorage.map((record) => keyOf(record.txId)));
  const lost = held.filter(
    (record) =>
      ownWrites.has(keyOf(record.txId)) &&
      !keys.has(keyOf(record.txId)) &&
      isFollowed(record, nowMs)
  );
  if (lost.length === 0) {
    return fromStorage;
  }
  const restored = merge(fromStorage, lost);
  save(restored);
  return restored;
}

function listenToOtherTabs(): void {
  if (storageHeard || typeof window === "undefined") {
    return;
  }
  storageHeard = true;
  window.addEventListener("storage", onStorage);
  window.addEventListener("pagehide", releaseLease);
  document.addEventListener("visibilitychange", onVisibility);
}

/**
 * Follows a write the 6529 Network put in a block: `status` the answer
 * that said so, `expiresAt` the draft's, `about` what the page says the
 * write is about. Nothing is followed for a status that names no block;
 * one already final is remembered as final.
 */
export function followInBlock(
  txId: Hex,
  primaryType: string,
  expiresAt: number,
  status: ChainTxStatus,
  about: InBlockAbout = {}
): void {
  const nowMs = Date.now();
  const record = inBlockRecordOf(
    { txId, primaryType, expiresAt },
    status,
    nowMs,
    about
  );
  if (record === null) {
    return;
  }
  if (isSettledPhase(record.phase)) {
    finalAtReturn.push(keyOf(txId));
    finalAtReturn.splice(0, finalAtReturn.length - FINAL_AT_RETURN_KEPT);
    keepReturnedVote(record);
    return;
  }
  track(record);
}

function track(record: InBlockRecord): void {
  const nowMs = Date.now();
  listenToOtherTabs();
  ownWrites.add(keyOf(record.txId));
  held = merge([record], merge(load(nowMs), held));
  save(held);
  emitChange();
  schedule();
}

/** The foreground rating form polls until inclusion or timeout. */
const foreground = new Set<string>();

export function ratingPending(scope: string): boolean {
  const now = Date.now();
  return merge(load(now), held).some(
    (record) =>
      record.scope === scope &&
      record.phase === "waiting" &&
      isFollowed(record, now)
  );
}

/** Save before releasing the nonce turn. Height zero means no block seen. */
export function trackSubmittedRating(
  txId: Hex,
  expiresAt: number,
  scope: string,
  wallet: Hex
): void {
  foreground.add(keyOf(txId));
  track({
    txId,
    expiresAt,
    scope,
    wallet: walletKey(wallet),
    primaryType: "RatingSet",
    phase: "waiting",
    write: null,
    height: 0,
    block: null,
    resultName: null,
    amount: null,
    seenAt: Date.now(),
    misses: 0,
    lapses: 0,
  });
}

/** On timeout the watcher takes over. Otherwise the normal block follower
 * takes the completed transaction, including any provisional refusal. */
export function finishRatingWait(txId: Hex, answered: boolean): void {
  const key = keyOf(txId);
  if (!foreground.delete(key) || !answered) return;
  held = merge(load(Date.now()), held).filter(
    (record) => keyOf(record.txId) !== key || record.height !== 0
  );
  ownWrites.delete(key);
  save(held);
  emitChange();
}

/** Takes up the records a reload or another tab of this browser left. */
export function resumeInBlock(): void {
  const nowMs = Date.now();
  listenToOtherTabs();
  if (storageHoldsAll) {
    // Storage holds every record: what it lacks another tab settled (or
    // a crossing save dropped, and this tab put back).
    held = takeStored(nowMs);
  } else {
    // Another tab's copy is the newer one.
    held = merge(load(nowMs), held).filter((record) =>
      isFollowed(record, nowMs)
    );
    save(held);
  }
  emitChange();
  schedule();
}

/** Hears each record whose phase moves; returns the unsubscribe. */
export function subscribeInBlock(listener: InBlockListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hears any change to the followed writes; returns the unsubscribe. */
export function subscribeInBlockChanges(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

/** The writes followed in this browser now, unsettled. */
export function followedInBlock(): readonly InBlockRecord[] {
  return held;
}

/**
 * Runs `run` again when a write whose block wasn't kept goes back into a
 * block, or final, after `run` ran without it: the refresh it stands for
 * may have read the write as it was before. It stops listening once no
 * such write is left, settled or past its time.
 */
function rearmOnReturn(run: () => void): void {
  if (!held.some((record) => record.phase === "waiting")) {
    return;
  }
  const stop = () => {
    unsubscribe();
    rearmStops.delete(stop);
  };
  const unsubscribe = subscribeInBlock((record, previous) => {
    if (
      previous === "waiting" &&
      (record.phase === "in_block" || record.phase === "final")
    ) {
      stop();
      afterInBlockSettled(run);
    }
  });
  rearmStops.add(stop);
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
  const once = () => {
    if (done) {
      return;
    }
    done = true;
    settledWaiters.delete(once);
    // Set below before anything can call this.
    clearTimeout(bound);
    fire();
  };
  const bound = setTimeout(once, REFRESH_WAIT_MS);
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
