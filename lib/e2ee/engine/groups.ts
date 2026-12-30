import { profileOfLeaf } from "./member-identity";
import { cacheMessage } from "./history";
import { advanceActivity, countsAsActivity } from "./inbox-activity";
import type {
  LeafActivity,
  StoredGroup,
  StoredMember,
  StoredNotice,
} from "../records";
import type { WasmGroupSummary, WasmLeaf } from "../wasm-types";
import { checkpoint, type EngineContext } from "./context";
import { collapsibleSafetyNotice, noticeMessage } from "./notices";
import type { MemberRef } from "./required-changes";
import { compareMessages, type GroupRuntime } from "./store";

export { profileOfLeaf };

/** Group record helpers shared by sync, commits and membership changes. */

const MAX_EPOCH_FPS = 8;

export function newRuntime(record: StoredGroup): GroupRuntime {
  return {
    record,
    messages: new Map(),
    originals: new Map(),
    windowIds: null,
    followingLatest: true,
    historyLoaded: false,
    dirty: new Set(),
    deleted: new Set(),
    outbox: new Map(),
    stallSince: null,
    sendFailingSince: null,
    commitFailing: false,
  };
}

export function newGroupRecord(input: {
  summary: WasmGroupSummary;
  now: number;
  joinedAt: number;
  createdAt: number;
}): StoredGroup {
  const { summary } = input;
  return {
    g: summary.g.toLowerCase(),
    status: "active",
    ciphersuite: summary.ciphersuite,
    metadata: summary.metadata,
    cursor: 0,
    epoch: summary.epoch,
    epochFp: summary.epoch_fp,
    epochFps: { [String(summary.epoch)]: summary.epoch_fp },
    commitKey: summary.commit_key,
    members: summary.members.map((leaf) => ({
      deviceKey: leaf.device_key.toLowerCase(),
      profileId: null,
      leaf: leaf.leaf,
      identity: leaf.identity,
    })),
    splitView: false,
    invalidReason: null,
    delayed: false,
    leaving: [],
    badGrants: [],
    activity: {},
    lastSelfUpdateAt: input.joinedAt,
    selfUpdateRequested: false,
    rosterCheckNeeded: false,
    sentSeqs: [],
    readSeq: 0,
    createdAt: input.createdAt,
    lastActivityAt: summary.epoch === 0 ? input.createdAt : 0,
    joinedAt: input.joinedAt,
    updatedAt: input.now,
    pendingCommit: null,
  };
}

export const memberRefs = (record: StoredGroup): MemberRef[] =>
  record.members.map((member) => ({
    deviceKey: member.deviceKey,
    profileId: member.profileId,
  }));

export async function leafRefs(
  ctx: EngineContext,
  leaves: readonly WasmLeaf[]
): Promise<MemberRef[]> {
  const out: MemberRef[] = [];
  for (const leaf of leaves) {
    const deviceKey = leaf.device_key.toLowerCase();
    out.push({ deviceKey, profileId: await profileOfLeaf(ctx, deviceKey) });
  }
  return out;
}

/** Mirrors a GroupSummary into the record (members, epoch, fp, metadata). */
export async function applySummary(
  ctx: EngineContext,
  runtime: GroupRuntime,
  summary: WasmGroupSummary
): Promise<void> {
  const record = runtime.record;
  const members: StoredMember[] = [];
  for (const leaf of summary.members) {
    const deviceKey = leaf.device_key.toLowerCase();
    members.push({
      deviceKey,
      profileId: await profileOfLeaf(ctx, deviceKey),
      leaf: leaf.leaf,
      identity: leaf.identity,
    });
  }
  if (record.members.length > 0 && record.epoch !== summary.epoch) {
    const previous = {
      ...record.previousPollRosters,
      [String(record.epoch)]: record.members.map((member) =>
        member.deviceKey.toLowerCase()
      ),
    };
    // OpenMLS only keeps the two previous application-message epochs.
    const epochs = Object.keys(previous).sort((left, right) => +right - +left);
    record.previousPollRosters = Object.fromEntries(
      epochs.slice(0, 2).map((epoch) => [epoch, previous[epoch] ?? []])
    );
  }
  record.members = members;
  record.epoch = summary.epoch;
  record.epochFp = summary.epoch_fp;
  record.commitKey = summary.commit_key;
  record.metadata = summary.metadata;
  const fps = { ...record.epochFps, [String(summary.epoch)]: summary.epoch_fp };
  const keep = Object.keys(fps)
    .map(Number)
    .sort((a, b) => b - a)
    .slice(0, MAX_EPOCH_FPS);
  record.epochFps = Object.fromEntries(
    keep.map((epoch) => [String(epoch), fps[String(epoch)] ?? ""])
  );
  const leafKeys = new Set(members.map((member) => member.deviceKey));
  record.leaving = record.leaving.filter((key) => leafKeys.has(key));
  record.badGrants = record.badGrants.filter((key) => leafKeys.has(key));
  const activity: Record<string, LeafActivity> = {};
  for (const key of leafKeys) {
    const entry = record.activity[key];
    if (entry) {
      activity[key] = entry;
    }
  }
  record.activity = activity;
  ctx.store.touch(record.g);
}

export function touchActivity(
  record: StoredGroup,
  deviceKeys: readonly string[],
  at: number
): void {
  for (const key of deviceKeys) {
    record.activity[key.toLowerCase()] = { at, known: true };
  }
}

/**
 * Appends notices for the entry at `seq`, collapsing key-only updates, and
 * invalidates the timeline snapshot: callers add notices after
 * `applySummary`, whose store notification may already have re-cached the
 * timeline without them.
 */
export function addNotices(
  ctx: EngineContext,
  runtime: GroupRuntime,
  notices: readonly StoredNotice[],
  seq: number,
  serverTs: number,
  options: { removeMember?: boolean; deviceJoin?: boolean } = {}
): void {
  // A self group has no timeline (D175, P60).
  if (runtime.record.metadata.kind === "self") {
    return;
  }
  const onlySafety =
    notices.length === 1 && notices[0]?.type === "safety_code_changed";
  if (onlySafety) {
    const tail = runtime.record.history?.tail;
    const ordered = [
      ...runtime.messages.values(),
      ...(tail ? [tail] : []),
    ].sort(compareMessages);
    const replace = collapsibleSafetyNotice(ordered.filter((m) => !m.pending));
    if (replace) {
      if (tail?.id === replace && !runtime.messages.has(replace))
        cacheMessage(runtime, structuredClone(tail));
      runtime.messages.delete(replace);
      runtime.dirty.delete(replace);
      runtime.deleted.add(replace);
    }
  }
  notices.forEach((notice, index) => {
    const message = noticeMessage({
      g: runtime.record.g,
      seq,
      index,
      serverTs,
      notice,
    });
    runtime.messages.set(message.id, message);
    runtime.dirty.add(message.id);
  });
  runtime.record.updatedAt = Math.max(runtime.record.updatedAt, serverTs);
  if (
    !options.deviceJoin &&
    notices.some((notice) => countsAsActivity(notice, options.removeMember))
  ) {
    advanceActivity(runtime.record, serverTs);
  }
  ctx.store.touch(runtime.record.g);
}

export function markInvalid(
  ctx: EngineContext,
  runtime: GroupRuntime,
  reason: string,
  splitView: boolean
): void {
  runtime.record.status = "invalid";
  delete runtime.record.pendingInvitation;
  runtime.record.invalidReason = reason;
  runtime.record.splitView = runtime.record.splitView || splitView;
  ctx.store.touch(runtime.record.g);
}

/** Ends local participation: MLS state is deleted, the timeline is kept. */
export async function markGone(
  ctx: EngineContext,
  runtime: GroupRuntime,
  status: "left" | "removed"
): Promise<void> {
  const g = runtime.record.g;
  if (ctx.mls?.hasGroup(g) === true) {
    ctx.mls.deleteGroup(g);
  }
  runtime.record.status = status;
  delete runtime.record.pendingInvitation;
  runtime.record.pendingCommit = null;
  runtime.record.delayed = false;
  ctx.store.touch(g);
  await checkpoint(ctx, { groups: [runtime] });
}
