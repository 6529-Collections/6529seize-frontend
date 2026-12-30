import type { LookupReads } from "../lookup-reads";
import { trimHistory, updateHistorySummary, cacheMessage } from "./history";
import { recoverActivity } from "./inbox-activity";
import type { E2eeApiClient } from "../api";
import type { ApiE2eeDevice } from "../api-types";
import { MlsClient } from "../mls-adapter";
import type {
  StoredDevice,
  StoredGroup,
  StoredMessage,
  StoredOutboxItem,
} from "../records";
import {
  type E2eeStorage,
  type E2eeStorageBatch,
  isE2eeStateConflict,
} from "../storage";
import type { E2eeEngineOptions, E2eeScheduler, WasmModule } from "../types";
import type { DeviceDirectory } from "./directory";
import { E2eeError } from "./errors";
import type { PqState } from "./pq-state";
import type { SerialQueue, TaskTracker, TimerSet } from "./runtime";
import type { EngineStore, GroupRuntime } from "./store";

export const DAY_MS = 86_400_000;

export interface EngineContext {
  readonly options: E2eeEngineOptions;
  readonly api: E2eeApiClient;
  readonly storage: E2eeStorage;
  readonly profileId: string;
  readonly now: () => number;
  readonly random: () => number;
  readonly scheduler: E2eeScheduler;
  readonly queue: SerialQueue;
  readonly tasks: TaskTracker;
  readonly timers: TimerSet;
  readonly store: EngineStore;
  readonly directory: DeviceDirectory;
  /** Post-quantum device approval (D258(b)): records, keys, flow state. */
  readonly pq: PqState;
  readonly lookupReads: LookupReads;
  readonly knownDeviceProfiles: Map<string, string | null>;
  wasm: WasmModule | null;
  mls: MlsClient | null;
  device: StoredDevice | null;
  /** WASM state as of the last checkpoint (rollback target). */
  lastState: Uint8Array | null;
  /**
   * Version of the persisted state this engine last loaded or wrote. Every
   * write is a compare-and-swap on it, so a stale tab never overwrites newer
   * state (and never brings deleted epoch secrets back to disk).
   */
  stateVersion: number;
  /** Serialises storage writes so each one sees the previous version. */
  persistChain: Promise<void>;
  disposed: boolean;
  /**
   * No new history comes in (sync, polling, wake events) while true: a
   * final backup before local data is removed then holds everything.
   */
  incomingPaused: boolean;
  lastMeAt: number;
  /**
   * Own devices' last-resort KeyPackage expiry (s) as GET /e2ee/me last
   * listed it: a sibling that replaced it may have updated (P60 §2 rule 6).
   */
  ownKeyPackages: Map<string, number | null>;
  /**
   * The profile's devices as GET /e2ee/me last listed them (at `lastMeAt`),
   * revoked ones of the last 90 days included: the self-group claim budget
   * is shared out from it (self-group-budget.ts).
   */
  ownDevices: ApiE2eeDevice[];
  /**
   * When `ownDevices` was listed: this device's clock then, and monotonic
   * time then (self-group-budget.ts).
   */
  listedAt: { wall: number; mono: number } | null;
  /** Monotonic milliseconds (EngineOptions.monotonic). */
  readonly monotonic: () => number;
  /**
   * The API refused `replace_one_time` (it predates the field): this run
   * keeps the usual upkeep and does not ask again.
   */
  poolReplaceRefused: boolean;
  lastWakeAt: number;
  openConversation: string | null;
  openUntil: number;
  /** Read-state sync (D175, P60); set once the engine is built. */
  readSync: ReadSyncHooks | null;
}

/**
 * What log processing tells read-state sync (engine/read-sync.ts). Calls
 * run inside the serial queue and must not wait on it.
 */
export interface ReadSyncHooks {
  /** A decrypted payload of a self group. */
  receive(
    runtime: GroupRuntime,
    body: Uint8Array,
    senderDeviceKey: string
  ): void;
  /** This profile's own message, sent from another device, at `seq`. */
  ownMessage(runtime: GroupRuntime, seq: number): void;
  /** This device committed adds of own devices to a self group. */
  devicesAdded(g: string, deviceKeys: readonly string[]): void;
  /** This device joined a group through a Welcome. */
  joined(runtime: GroupRuntime): void;
}

/** Read afresh after awaits; disposal can happen while a read is in flight. */
export const isDisposed = (ctx: EngineContext): boolean => ctx.disposed;

export function requireMls(ctx: EngineContext): MlsClient {
  if (!ctx.mls || ctx.disposed) {
    throw new E2eeError(ctx.disposed ? "E2EE_DISPOSED" : "E2EE_NOT_READY");
  }
  return ctx.mls;
}

export function requireDevice(ctx: EngineContext): StoredDevice {
  if (!ctx.device?.registered || ctx.disposed) {
    throw new E2eeError(ctx.disposed ? "E2EE_DISPOSED" : "E2EE_NOT_READY");
  }
  return ctx.device;
}

export const ownDeviceKey = (ctx: EngineContext): string =>
  requireDevice(ctx).deviceKey;

export function requireGroup(ctx: EngineContext, g: string): GroupRuntime {
  const runtime = ctx.store.groups.get(g.toLowerCase());
  if (!runtime) {
    throw new E2eeError("E2EE_NO_CONVERSATION");
  }
  return runtime;
}

export function requireActiveGroup(
  ctx: EngineContext,
  g: string
): GroupRuntime {
  const runtime = requireGroup(ctx, g);
  if (runtime.record.status === "superseded") {
    throw new E2eeError("E2EE_SUPERSEDED");
  }
  if (runtime.record.status !== "active") {
    throw new E2eeError("E2EE_CONVERSATION_INACTIVE");
  }
  return runtime;
}

interface CheckpointExtra {
  groups?: readonly GroupRuntime[];
  deleteGroups?: string[];
  outbox?: StoredOutboxItem[];
  deleteOutbox?: string[];
  messages?: StoredMessage[];
  device?: StoredDevice;
  /** Skip exporting the WASM state (nothing MLS-related changed). */
  skipWasm?: boolean;
}

interface PreviousHistorySummary {
  runtime: GroupRuntime;
  history: StoredGroup["history"];
  readSeq: number;
}

function restoreHistorySummaries(
  ctx: EngineContext,
  previousSummaries: readonly PreviousHistorySummary[]
): void {
  // Dirty records remain retryable; their summary deltas must apply once.
  for (const previous of previousSummaries) {
    const { runtime, history, readSeq } = previous;
    if (history) {
      runtime.record.history = history;
      if (runtime.record.readSeq > readSeq) {
        history.unread = 0;
        history.mentions = 0;
      }
    } else delete runtime.record.history;
    ctx.store.touch(runtime.record.g);
  }
}

function finishHistoryCheckpoint(
  ctx: EngineContext,
  runtime: GroupRuntime
): void {
  for (const id of runtime.dirty) {
    const message = runtime.messages.get(id);
    if (message) {
      // Replace mutated objects so unchanged UI snapshots keep their identity.
      cacheMessage(runtime, structuredClone(message));
      if (runtime.followingLatest) runtime.windowIds?.add(id);
    }
  }
  for (const id of runtime.deleted) {
    runtime.originals.delete(id);
    runtime.windowIds?.delete(id);
  }
  runtime.dirty.clear();
  runtime.deleted.clear();
  if (runtime.followingLatest && runtime.windowIds) {
    const latest = [...runtime.messages.values()]
      .filter((message) => runtime.windowIds?.has(message.id))
      .sort((a, b) =>
        a.pending === b.pending
          ? a.seq - b.seq
          : Number(a.pending) - Number(b.pending)
      )
      .slice(-100);
    runtime.windowIds = new Set(latest.map((message) => message.id));
  }
  trimHistory(runtime, ctx.openConversation === runtime.record.g);
  ctx.store.touch(runtime.record.g);
}

/**
 * Persists the WASM state together with the given group records and their
 * changed messages in one atomic write. Called BEFORE submitting anything the
 * WASM produced (8.7) and after processing log items.
 */
function groupWrites(runtimes: readonly GroupRuntime[]): E2eeStorageBatch {
  const groups: StoredGroup[] = [];
  const messages: StoredMessage[] = [];
  const deleteMessages: { g: string; id: string }[] = [];
  for (const runtime of runtimes) {
    groups.push(runtime.record);
    for (const id of runtime.dirty) {
      const message = runtime.messages.get(id);
      if (message) {
        messages.push(message);
      }
    }
    for (const id of runtime.deleted) {
      deleteMessages.push({ g: runtime.record.g, id });
    }
  }
  return { groups, messages, deleteMessages };
}

/** Drops empty lists so a batch only touches what changed. */
function compact(batch: E2eeStorageBatch): E2eeStorageBatch {
  const out: E2eeStorageBatch = {};
  if (batch.device) {
    out.device = batch.device;
  }
  if (batch.wasmState) {
    out.wasmState = batch.wasmState;
  }
  const lists = [
    "groups",
    "deleteGroups",
    "messages",
    "deleteMessages",
    "outbox",
    "deleteOutbox",
  ] as const;
  for (const key of lists) {
    const value = batch[key];
    if (value !== undefined && value.length > 0) {
      Object.assign(out, { [key]: value });
    }
  }
  return out;
}

/**
 * Runs one storage write with this engine's state version. On success the
 * version moves on; on a conflict another engine owns newer state, so this
 * one stops (and tells its host) instead of writing anything else.
 */
function persist(
  ctx: EngineContext,
  write: (expectedVersion: number) => Promise<void>
): Promise<void> {
  const previous = ctx.persistChain;
  const run = (async () => {
    await previous;
    try {
      await write(ctx.stateVersion);
    } catch (error) {
      if (isE2eeStateConflict(error) && !ctx.disposed) {
        ctx.disposed = true;
        ctx.options.onStateConflict?.();
      }
      throw error;
    }
    ctx.stateVersion += 1;
  })();
  ctx.persistChain = run.catch(() => undefined);
  return run;
}

/** Runs a storage write under the engine's state version (CAS, then +1). */
export function persistStored(
  ctx: EngineContext,
  write: (expectedVersion: number) => Promise<void>
): Promise<void> {
  return persist(ctx, write);
}

/** Clears this profile's local state under the engine's state version. */
export function clearStoredState(ctx: EngineContext): Promise<void> {
  return persist(ctx, (expectedVersion) =>
    ctx.storage.clearProfile(ctx.profileId, expectedVersion)
  );
}

/**
 * Persists the WASM state together with the given group records and their
 * changed messages in one atomic write. Called BEFORE submitting anything the
 * WASM produced (8.7) and after processing log items.
 */
export async function checkpoint(
  ctx: EngineContext,
  extra: CheckpointExtra = {}
): Promise<void> {
  const runtimes = extra.groups ?? [];
  const previousSummaries = runtimes.map((runtime) => ({
    runtime,
    history: runtime.record.history,
    readSeq: runtime.record.readSeq,
  }));
  const state =
    ctx.mls && extra.skipWasm !== true ? ctx.mls.exportState() : null;
  for (const runtime of runtimes) updateHistorySummary(ctx, runtime);
  const writes = groupWrites(runtimes);
  const batch = compact({
    ...writes,
    messages: [...(extra.messages ?? []), ...(writes.messages ?? [])],
    ...(state ? { wasmState: state } : {}),
    ...(extra.device ? { device: extra.device } : {}),
    ...(extra.deleteGroups ? { deleteGroups: extra.deleteGroups } : {}),
    ...(extra.outbox ? { outbox: extra.outbox } : {}),
    ...(extra.deleteOutbox ? { deleteOutbox: extra.deleteOutbox } : {}),
  });
  try {
    await persist(ctx, (expectedVersion) =>
      ctx.storage.writeBatch(ctx.profileId, { ...batch, expectedVersion })
    );
  } catch (error) {
    restoreHistorySummaries(ctx, previousSummaries);
    throw error;
  }
  if (state) {
    ctx.lastState = state;
  }
  for (const runtime of runtimes) finishHistoryCheckpoint(ctx, runtime);
}

/** Status check that also defeats stale narrowing across awaits. */
export const isActive = (
  runtime: GroupRuntime | undefined
): runtime is GroupRuntime => runtime?.record.status === "active";

/**
 * Restores the WASM state and group records of the last checkpoint after a
 * failure in the middle of processing (consumed ratchet secrets come back).
 */
export async function rollback(ctx: EngineContext): Promise<void> {
  if (!ctx.wasm || !ctx.lastState || ctx.disposed) {
    return;
  }
  ctx.mls?.dispose();
  ctx.mls = MlsClient.load(ctx.wasm, ctx.lastState);
  const stored = await ctx.storage.listGroups(ctx.profileId);
  for (const record of stored) {
    const runtime = ctx.store.groups.get(record.g);
    if (runtime) {
      await recoverActivity(ctx, record);
      runtime.record = record;
      // The restored cursor may predate the last catch-up: fetch again.
      delete runtime.listedThrough;
      runtime.messages.clear();
      runtime.originals.clear();
      runtime.dirty.clear();
      runtime.deleted.clear();
      const rows = await ctx.storage.pageMessages(ctx.profileId, record.g);
      for (const row of rows) cacheMessage(runtime, row);
      runtime.windowIds = null;
      runtime.followingLatest = true;
      trimHistory(runtime, ctx.openConversation === record.g);
    }
  }
  ctx.store.touch();
}
