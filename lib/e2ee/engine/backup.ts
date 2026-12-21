import { historyKey, type HistoryKey } from "../history-order";
import { loadMessage, recountUnread, trimHistory } from "./history";
import type {
  BackupGroupRecord,
  BackupHistory,
  BackupMessageRecord,
} from "../backup/format";
import type { StoredGroup, StoredMessage } from "../records";
import { checkpoint, ownDeviceKey, type EngineContext } from "./context";
import type { ConversationPins } from "./conversation-pins";
import { newRuntime } from "./groups";
import {
  inheritActivity,
  knownActivity,
  mergeBackupActivity,
  restoredActivity,
} from "./inbox-activity";
import { memberProfileIds, resolveProfiles } from "./setup";
import type { GroupRuntime } from "./store";

/**
 * Engine side of encrypted history backups. The backup module reads copies of
 * the decrypted history (never MLS state) and hands restored history back.
 */

function withoutPending(message: StoredMessage): BackupMessageRecord {
  const { pending: _pending, ...rest } = message;
  return rest;
}

function backupGroup(record: StoredGroup): BackupGroupRecord {
  return {
    g: record.g,
    metadata: structuredClone(record.metadata),
    members: record.members.map((member) => ({ ...member })),
    epoch: record.epoch,
    epochFp: record.epochFp,
    createdAt: record.createdAt,
    joinedAt: record.joinedAt,
    lastActivityAt: knownActivity(record),
    updatedAt: record.updatedAt,
  };
}

export async function backupHistory(
  ctx: EngineContext
): Promise<BackupHistory> {
  const out: BackupHistory = { groups: [], messages: [] };
  // Read positions go into the backup with read-state sync on (P60 §5).
  const withReads = ctx.options.readSync === true;
  const reads: Record<string, number> = {};
  for (const runtime of ctx.store.groups.values()) {
    const record = runtime.record;
    // A self group holds no history, only read-state sync (D175, P60).
    if (record.metadata.kind === "self") {
      continue;
    }
    if (withReads && record.readSeq > 0) {
      reads[record.g] = record.readSeq;
    }
    out.groups.push(backupGroup(record));
    let after: HistoryKey = [0, Number.NEGATIVE_INFINITY, 0, ""];
    for (;;) {
      const rows = await ctx.storage.pageMessages(ctx.profileId, record.g, {
        after,
        limit: 200,
      });
      if (!rows.length) break;
      out.messages.push(
        ...rows.filter((message) => !message.pending).map(withoutPending)
      );
      after = historyKey(rows.at(-1)!);
    }
  }
  if (Object.keys(reads).length > 0) {
    out.reads = reads;
  }
  const saved = ctx.device?.conversationPins;
  const pins = Object.values(saved?.versions ?? {});
  if (pins.length > 0) out.pins = pins;
  const pinRanks = Object.values(saved?.ranks ?? {});
  if (pinRanks.length > 0) out.pinRanks = pinRanks;
  return out;
}

/**
 * A conversation known only from the backup: read-only ("restored") until
 * this device joins it through a normal MLS device add. Cursor 0 so the join
 * processes the log from this device's first epoch.
 */
function restoredGroup(
  record: BackupHistory["groups"][number],
  readSeq: number
): StoredGroup {
  return {
    g: record.g.toLowerCase(),
    status: "restored",
    metadata: structuredClone(record.metadata),
    cursor: 0,
    epoch: record.epoch,
    epochFp: record.epochFp,
    epochFps: {},
    commitKey: "",
    members: record.members.map((member) => ({
      ...member,
      deviceKey: member.deviceKey.toLowerCase(),
    })),
    splitView: false,
    invalidReason: null,
    delayed: false,
    leaving: [],
    badGrants: [],
    activity: {},
    lastSelfUpdateAt: 0,
    selfUpdateRequested: false,
    rosterCheckNeeded: false,
    sentSeqs: [],
    readSeq,
    createdAt: record.createdAt,
    joinedAt: record.joinedAt,
    updatedAt: record.updatedAt,
    lastActivityAt: 0,
    pendingCommit: null,
  };
}

function groupMessages(
  messages: readonly BackupMessageRecord[]
): Map<string, BackupMessageRecord[]> {
  const out = new Map<string, BackupMessageRecord[]>();
  for (const message of messages) {
    const g = message.g.toLowerCase();
    const list = out.get(g) ?? [];
    list.push(message);
    out.set(g, list);
  }
  return out;
}

export async function importBackupHistory(
  ctx: EngineContext,
  history: BackupHistory,
  pins: ConversationPins
): Promise<{ conversations: number; messages: number }> {
  const result = await ctx.queue.run(() => importHistory(ctx, history, pins));
  await resolveProfiles(ctx, memberProfileIds(ctx));
  return result;
}

/**
 * Merges restored history into local state: local copies win (they are this
 * device's own view), missing messages are added, unknown conversations are
 * added as read-only. Must run inside the serial queue.
 */
async function importHistory(
  ctx: EngineContext,
  history: BackupHistory,
  pins: ConversationPins
): Promise<{ conversations: number; messages: number }> {
  const records = new Map(
    history.groups.map((group) => [group.g.toLowerCase(), group])
  );
  const messagesByGroup = groupMessages(history.messages);
  const reads = new Map(
    Object.entries(history.reads ?? {}).map(([g, seq]) => [
      g.toLowerCase(),
      seq,
    ])
  );
  const pending = new Map<GroupRuntime, RestoreBatch>();
  const restoredHere = new Set<string>();
  let conversations = 0;
  let imported = 0;
  for (const [g, record] of records) {
    const restored = messagesByGroup.get(g) ?? [];
    const maxSeq = restored.reduce(
      (max, message) => Math.max(max, message.seq),
      0
    );
    let runtime = ctx.store.groups.get(g);
    if (!runtime) {
      // P60 §5: the backed-up read position when there is one, but never
      // past the chat's latest known message, the last one restored; without
      // one everything restored counts as read, as before.
      const read = Math.min(reads.get(g) ?? maxSeq, maxSeq);
      runtime = newRuntime(restoredGroup(record, read));
      restoredHere.add(g);
      conversations += 1;
    }
    imported += await stageRestoredGroup(
      ctx,
      pending,
      runtime,
      restored,
      record.lastActivityAt
    );
  }
  await saveRestoredBatches(ctx, pending);
  await applyBackedUpReads(
    ctx,
    new Map([...reads].filter(([g]) => !restoredHere.has(g)))
  );
  await pins.merge({ pins: history.pins ?? [], ranks: history.pinRanks ?? [] });
  return { conversations, messages: imported };
}

interface RestoreBatch {
  rows: Map<string, StoredMessage>;
  at: number;
}

const RESTORE_BATCH_SIZE = 100;

/** Defer a full batch until we know if it ends the chat. The final rows
 * and the backed-up date (which can include reactions) belong together. */
async function stageRestoredGroup(
  ctx: EngineContext,
  pending: Map<GroupRuntime, RestoreBatch>,
  runtime: GroupRuntime,
  restored: readonly BackupMessageRecord[],
  savedAt: number | undefined
): Promise<number> {
  const g = runtime.record.g;
  const rows = new Map<string, StoredMessage>();
  let added = 0;
  for (const message of restored) {
    if (rows.has(message.id)) continue;
    if (await loadMessage(ctx, runtime, message.id)) {
      trimHistory(runtime, ctx.openConversation === g);
      continue;
    }
    if (rows.size === RESTORE_BATCH_SIZE) {
      pending.set(runtime, {
        rows,
        at: restoredActivity(undefined, [...rows.values()], ctx.profileId),
      });
      await saveRestoredBatches(ctx, pending);
      rows.clear();
    }
    rows.set(message.id, { ...message, g, pending: false });
    added += 1;
  }
  pending.set(runtime, {
    rows,
    at: restoredActivity(savedAt, restored, ctx.profileId),
  });
  // Small chats still share one write. Finish a multi-batch chat before
  // attempting another chat that could fail independently.
  if (added >= RESTORE_BATCH_SIZE) await saveRestoredBatches(ctx, pending);
  return added;
}

async function saveRestoredBatches(
  ctx: EngineContext,
  pending: Map<GroupRuntime, RestoreBatch>
): Promise<void> {
  if (!pending.size) return;
  const previous = new Map<GroupRuntime, StoredGroup>();
  try {
    for (const [runtime, { rows, at }] of pending) {
      previous.set(runtime, { ...runtime.record });
      await mergeBackupActivity(ctx, runtime.record, at);
      for (const [id, message] of rows) {
        runtime.messages.set(id, message);
        runtime.dirty.add(id);
      }
    }
    await checkpoint(ctx, { groups: [...pending.keys()], skipWasm: true });
  } catch (error) {
    for (const [runtime, record] of previous) {
      inheritActivity(runtime.record, record);
      // Only remove rows introduced by this write. Unrelated unsaved local
      // changes must remain available for the engine's own retry.
      for (const id of pending.get(runtime)!.rows.keys()) {
        runtime.dirty.delete(id);
        runtime.messages.delete(id);
      }
      ctx.store.touch(record.g);
    }
    throw error;
  }
  for (const runtime of pending.keys()) {
    if (!ctx.store.groups.has(runtime.record.g)) {
      ctx.store.groups.set(runtime.record.g, runtime);
      ctx.store.touch(runtime.record.g);
    }
  }
  pending.clear();
}

/**
 * The latest position each joined chat is known to have: its last_seq as
 * the server lists it now, else this device's own cursor (P60 §5).
 */
async function latestKnown(
  ctx: EngineContext,
  runtimes: readonly GroupRuntime[]
): Promise<Map<string, number>> {
  const listed = new Map<string, number>();
  try {
    for (const item of await ctx.api.getDeviceGroups(ownDeviceKey(ctx))) {
      listed.set(item.group.toLowerCase(), item.last_seq);
    }
  } catch {
    // Without the list, the device's own cursor is the latest it knows.
  }
  return new Map(
    runtimes.map((runtime) => [
      runtime.record.g,
      listed.get(runtime.record.g) ?? runtime.record.cursor,
    ])
  );
}

/**
 * Moves chats this device already has forward to a backed-up read position
 * (never back), then recounts their unread messages (D175, P60 §5).
 */
async function applyBackedUpReads(
  ctx: EngineContext,
  reads: ReadonlyMap<string, number>
): Promise<void> {
  const candidates = [...reads].flatMap(([g, seq]) => {
    const runtime = ctx.store.groups.get(g);
    return runtime &&
      runtime.record.metadata.kind !== "self" &&
      seq > runtime.record.readSeq
      ? [{ runtime, seq }]
      : [];
  });
  if (candidates.length === 0) {
    return;
  }
  // Never past the chat's latest known position: a backed-up position
  // beyond it is cut to it, not applied blindly.
  const latest = await latestKnown(
    ctx,
    candidates.map((item) => item.runtime)
  );
  const moved: GroupRuntime[] = [];
  for (const { runtime, seq } of candidates) {
    const position = Math.min(seq, latest.get(runtime.record.g) ?? 0);
    if (position > runtime.record.readSeq) {
      runtime.record.readSeq = position;
      moved.push(runtime);
    }
  }
  if (moved.length === 0) {
    return;
  }
  await checkpoint(ctx, { groups: moved, skipWasm: true });
  await Promise.all(moved.map((runtime) => recountUnread(ctx, runtime)));
  await checkpoint(ctx, { groups: moved, skipWasm: true });
}
