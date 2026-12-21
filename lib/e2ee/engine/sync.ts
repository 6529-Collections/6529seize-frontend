import { asE2eeApiError } from "../api-errors";
import { grantCoversSuite } from "../grant";
import type {
  ApiE2eeGroup,
  ApiE2eeLogItem,
  ApiE2eeWelcome,
} from "../api-types";
import { MlsError } from "../mls-adapter";
import type { StoredGroup } from "../records";
import { E2EE_INITIAL_INBOX_WAIT_MS } from "../types";
import type { WasmWelcomeSummary } from "../wasm-types";
import { discardPendingCommit } from "./commit";
import {
  checkpoint,
  isActive,
  ownDeviceKey,
  requireDevice,
  requireMls,
  rollback,
  type EngineContext,
} from "./context";
import {
  dmParticipants,
  releaseHeldWelcome,
  retryWelcomeLater,
  type LeafOwner,
} from "./dm-join";
import { RetryableError } from "./errors";
import { requestWithDeadline } from "./runtime";
import {
  addNotices,
  applySummary,
  markGone,
  newGroupRecord,
  newRuntime,
  profileOfLeaf,
} from "./groups";
import { advanceActivity, inheritActivity } from "./inbox-activity";
import { processLogItem } from "./process";
import type { GroupRuntime } from "./store";
import { isValidMetadata } from "./validate";

/** Log catch-up and Welcome inbox (contract 8.1 order, 4.2 windows). */

const LOG_PAGE_LIMIT = 200;

const isNetworkish = (error: unknown): boolean => {
  if (error instanceof RetryableError) {
    return true;
  }
  const apiError = asE2eeApiError(error);
  return apiError !== null && (apiError.status === 0 || apiError.status >= 500);
};

function rosterHasDevice(group: ApiE2eeGroup, deviceKey: string): boolean {
  return group.roster.some(
    (entry) => entry.device_key.toLowerCase() === deviceKey
  );
}

async function afterPage(
  ctx: EngineContext,
  runtime: GroupRuntime,
  group: ApiE2eeGroup,
  caughtUp: boolean
): Promise<void> {
  const record = runtime.record;
  if (!caughtUp || !isActive(runtime)) {
    return;
  }
  // Our commit was never sequenced if the server is still at its epoch.
  if (record.pendingCommit?.epoch === group.epoch) {
    await discardPendingCommit(ctx, runtime);
  }
  if (!rosterHasDevice(group, ownDeviceKey(ctx))) {
    await markGone(ctx, runtime, "removed");
  }
}

async function fetchPage(ctx: EngineContext, runtime: GroupRuntime) {
  try {
    return await ctx.api.getLog(runtime.record.g, {
      deviceKey: ownDeviceKey(ctx),
      afterSeq: runtime.record.cursor,
      limit: LOG_PAGE_LIMIT,
    });
  } catch (error) {
    const apiError = asE2eeApiError(error);
    if (apiError?.status === 404 && apiError.code === "E2EE_NOT_MEMBER") {
      await markGone(ctx, runtime, "removed");
      return null;
    }
    throw error;
  }
}

/** Applies one page of log items; checkpoints after every entry (8.7). */
async function processPage(
  ctx: EngineContext,
  runtime: GroupRuntime,
  items: readonly ApiE2eeLogItem[]
): Promise<boolean> {
  let changed = false;
  for (const item of items) {
    if (item.seq <= runtime.record.cursor) {
      continue;
    }
    try {
      await processLogItem(ctx, runtime, item);
    } catch (error) {
      await rollback(ctx);
      throw error;
    }
    runtime.record.cursor = item.seq;
    changed = true;
    const stillActive = isActive(runtime);
    if (item.type === "entry" || !stillActive) {
      await checkpoint(ctx, { groups: [runtime] });
    }
    if (!stillActive) {
      break;
    }
  }
  return changed;
}

/**
 * Processes the group's log strictly in seq order until caught up. Must run
 * inside the serial queue. Returns whether anything was processed.
 */
export async function catchUpGroup(
  ctx: EngineContext,
  runtime: GroupRuntime
): Promise<boolean> {
  let changed = false;
  while (isActive(runtime)) {
    const page = await fetchPage(ctx, runtime);
    if (!page) {
      return true;
    }
    const processed = await processPage(ctx, runtime, page.items);
    const pageChanged =
      resolveInvitation(ctx, runtime, page.group) || processed;
    changed = changed || pageChanged;
    const next = page.next_after_seq;
    if (next !== null && next > runtime.record.cursor) {
      runtime.record.cursor = next;
    }
    if (pageChanged) {
      await checkpoint(ctx, { groups: [runtime] });
    }
    await afterPage(ctx, runtime, page.group, next === null);
    if (next === null) {
      // The server read the group row before the page, so every item this
      // device may see up to its last_seq is in what was just processed.
      runtime.listedThrough = Math.max(
        runtime.listedThrough ?? 0,
        page.group.last_seq
      );
      break;
    }
  }
  return changed;
}

/** Catch-up wrapper that turns network failures into "try later". */
export async function tryCatchUp(
  ctx: EngineContext,
  runtime: GroupRuntime
): Promise<boolean> {
  try {
    return await catchUpGroup(ctx, runtime);
  } catch (error) {
    if (isNetworkish(error)) {
      return false;
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Welcomes
// ---------------------------------------------------------------------------

/**
 * Resolves a Welcome (joined or refused): acknowledged, then no longer held.
 * When the acknowledgement fails the entry stays, so a redelivered Welcome
 * keeps the time left in its window.
 */
async function ack(
  ctx: EngineContext,
  welcome: ApiE2eeWelcome
): Promise<boolean> {
  try {
    await requestWithDeadline(
      ctx.scheduler,
      E2EE_INITIAL_INBOX_WAIT_MS,
      (signal) => ctx.api.ackWelcome(ownDeviceKey(ctx), welcome.id, signal)
    );
  } catch {
    // The acknowledgement is idempotent. A redelivery can retry it.
    return false;
  }
  releaseHeldWelcome(ctx, welcome.id);
  return true;
}

async function senderBlocked(
  ctx: EngineContext,
  profileIds: readonly (string | null)[]
): Promise<boolean> {
  const check = ctx.options.isBlocked;
  if (!check) {
    return false;
  }
  for (const profileId of profileIds) {
    if (
      profileId !== null &&
      profileId !== ctx.profileId &&
      (await check(profileId))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * A self group is joined only when this profile created it and every
 * member is one of this profile's devices (D175, P60 §2 rule 2).
 */
async function selfGroupOwnedHere(
  ctx: EngineContext,
  summary: WasmWelcomeSummary
): Promise<boolean> {
  if (summary.metadata.kind !== "self") {
    return true;
  }
  if (summary.metadata.created_by !== ctx.profileId) {
    return false;
  }
  for (const leaf of summary.members) {
    if ((await profileOfLeaf(ctx, leaf.device_key)) !== ctx.profileId) {
      return false;
    }
  }
  return true;
}

/**
 * 2.2/2.3 checks of every member; bad leaves become STRICT removals. Also
 * returns each leaf's owner per its device record and why none was found.
 */
async function checkWelcomeMembers(
  ctx: EngineContext,
  summary: WasmWelcomeSummary
): Promise<{
  senderOk: boolean;
  badGrants: string[];
  owners: LeafOwner[];
}> {
  const now = ctx.now();
  const badGrants: string[] = [];
  const owners: LeafOwner[] = [];
  let senderOk = false;
  const sender = summary.sender.device_key.toLowerCase();
  for (const leaf of summary.members) {
    const check = await ctx.directory.checkLeaf(leaf, now);
    const key = leaf.device_key.toLowerCase();
    owners.push(check);
    if (key === sender) {
      senderOk = check.ok;
    }
    if (!check.ok && key !== ownDeviceKey(ctx)) {
      badGrants.push(key);
    }
  }
  return { senderOk, badGrants, owners };
}

async function welcomeGroup(
  ctx: EngineContext,
  summary: WasmWelcomeSummary
): Promise<ApiE2eeGroup | null> {
  try {
    return await ctx.api.getGroup(summary.g, ownDeviceKey(ctx));
  } catch {
    return null;
  }
}

/** A Welcome can add another device for a member who already belongs. */
function isInvitation(
  ctx: EngineContext,
  group: ApiE2eeGroup,
  invitation: NonNullable<StoredGroup["pendingInvitation"]>
): boolean {
  // The server only lists current devices. Every device of ours present in
  // the Welcome must have joined at that epoch. If one left or rejoined,
  // we can no longer rule out an automatic device add.
  const { epoch, deviceKeys, unresolvedKeys } = invitation;
  if (!deviceKeys) return false;
  const required = new Set([ownDeviceKey(ctx), ...deviceKeys]);
  const unresolved = new Set(unresolvedKeys);
  for (const device of group.roster) {
    const key = device.device_key.toLowerCase();
    // Only the inbox date uses this roster. A device with no directory
    // entry can still be ruled out as ours when it belongs to a peer.
    if (device.profile_id !== ctx.profileId) {
      unresolved.delete(key);
      continue;
    }
    if (device.joined_epoch < epoch) return false;
    if (device.joined_epoch === epoch) {
      required.delete(key);
      unresolved.delete(key);
    }
  }
  return required.size === 0 && unresolved.size === 0;
}

/** Log pages already include the roster. Retry without delaying the Welcome
 * or requiring a second request just to resolve an inbox date. */
function resolveInvitation(
  ctx: EngineContext,
  runtime: GroupRuntime,
  group: ApiE2eeGroup
): boolean {
  const pending = runtime.record.pendingInvitation;
  if (!pending || group.epoch < pending.epoch) return false;
  if (isInvitation(ctx, group, pending)) {
    advanceActivity(runtime.record, pending.at);
  }
  delete runtime.record.pendingInvitation;
  return true;
}

async function acceptJoin(
  ctx: EngineContext,
  welcome: ApiE2eeWelcome,
  staged: WasmWelcomeSummary,
  checks: {
    badGrants: string[];
    splitView: boolean;
    group: ApiE2eeGroup | null;
    senderProfileId: string | null;
  }
): Promise<void> {
  const g = welcome.group.toLowerCase();
  const summary = requireMls(ctx).acceptWelcome(g);
  const now = ctx.now();
  const existing = ctx.store.groups.get(g);
  const record = newGroupRecord({
    summary,
    now,
    joinedAt: now,
    createdAt: welcome.created_at,
  });
  record.cursor = existing?.record.cursor ?? 0;
  record.readSeq = existing?.record.readSeq ?? 0;
  if (existing) inheritActivity(record, existing.record);
  if (existing?.record.history) record.history = existing.record.history;
  record.badGrants = checks.badGrants;
  record.splitView = checks.splitView;
  const runtime = existing ?? newRuntime(record);
  runtime.record = record;
  // A rejoin opens a new delivery window: catch up afresh.
  delete runtime.listedThrough;
  ctx.store.groups.set(g, runtime);
  await applySummary(ctx, runtime, summary);
  for (const member of record.members) {
    record.activity[member.deviceKey] = { at: now, known: false };
  }
  const senderKey = staged.sender.device_key.toLowerCase();
  record.activity[senderKey] = { at: welcome.created_at, known: true };
  const creation =
    welcome.epoch === 1 &&
    checks.senderProfileId === summary.metadata.created_by;
  const peer =
    checks.senderProfileId !== null && checks.senderProfileId !== ctx.profileId;
  const roster =
    checks.group && checks.group.epoch >= welcome.epoch ? checks.group : null;
  const evidence = {
    epoch: welcome.epoch,
    at: welcome.created_at,
    deviceKeys: record.members
      .filter((member) => member.profileId === ctx.profileId)
      .map((member) => member.deviceKey),
    unresolvedKeys: record.members
      .filter((member) => member.profileId === null)
      .map((member) => member.deviceKey),
  };
  if (!creation && peer && !roster) {
    record.pendingInvitation = evidence;
  }
  const invitation =
    peer && roster !== null && isInvitation(ctx, roster, evidence);
  addNotices(
    ctx,
    runtime,
    [
      {
        type: creation ? "created" : "joined",
        actorProfileId: checks.senderProfileId,
        targetProfileIds: [ctx.profileId],
      },
    ],
    record.cursor + 1,
    welcome.created_at,
    { deviceJoin: !creation && !invitation }
  );
  await checkpoint(ctx, { groups: [runtime] });
  ctx.readSync?.joined(runtime);
}

/** Resolves a Welcome by joining or rejecting it, or leaves it for a retry. */
async function handleWelcome(
  ctx: EngineContext,
  welcome: ApiE2eeWelcome
): Promise<boolean> {
  const mls = requireMls(ctx);
  const g = welcome.group.toLowerCase();
  const existing = ctx.store.groups.get(g);
  if (existing?.record.status === "active" && mls.hasGroup(g)) {
    return ack(ctx, welcome);
  }
  if (await senderBlocked(ctx, [welcome.added_by_profile_id])) {
    return ack(ctx, welcome);
  }
  let staged: WasmWelcomeSummary;
  try {
    staged = mls.joinWelcome(g, welcome.data, welcome.ratchet_tree);
  } catch (error) {
    if (!(error instanceof MlsError)) {
      throw error;
    }
    return ack(ctx, welcome);
  }
  try {
    const metadataOk =
      isValidMetadata(staged.metadata) &&
      staged.metadata.g.toLowerCase() === g &&
      // A group of a suite this device's grant does not cover (D172).
      grantCoversSuite(requireDevice(ctx).grant, staged.ciphersuite);
    const checks = await checkWelcomeMembers(ctx, staged);
    const senderProfileId = await profileOfLeaf(ctx, staged.sender.device_key);
    const refused =
      !metadataOk ||
      !checks.senderOk ||
      !(await selfGroupOwnedHere(ctx, staged)) ||
      (await senderBlocked(ctx, [senderProfileId]));
    const participants = refused
      ? "refused"
      : await dmParticipants(ctx, staged, checks.owners, senderProfileId);
    // Left unacknowledged (its KeyPackage kept) for a later sync; the
    // Welcomes after it are still handled now.
    if (participants === "unknown" && retryWelcomeLater(ctx, welcome.id)) {
      return false;
    }
    if (participants !== "ok") {
      mls.rejectWelcome(g);
      await checkpoint(ctx);
      return ack(ctx, welcome);
    }
    const group = await welcomeGroup(ctx, staged);
    const splitView =
      group !== null &&
      group.epoch === staged.epoch &&
      group.commit_key.toLowerCase() !== staged.commit_key.toLowerCase();
    await acceptJoin(ctx, welcome, staged, {
      badGrants: checks.badGrants,
      splitView,
      group,
      senderProfileId,
    });
    return ack(ctx, welcome);
  } catch (error) {
    await rollback(ctx);
    throw error;
  }
}

/** Whether all pending Welcomes were resolved. Runs inside the queue. */
export async function processInbox(ctx: EngineContext): Promise<boolean> {
  const welcomes = await requestWithDeadline(
    ctx.scheduler,
    E2EE_INITIAL_INBOX_WAIT_MS,
    (signal) => ctx.api.getWelcomes(ownDeviceKey(ctx), signal)
  );
  let complete = true;
  for (const welcome of welcomes) {
    // Each Welcome may change the shared MLS state before the next one.
    const resolved = await handleWelcome(ctx, welcome); // NOSONAR
    if (!resolved) complete = false;
  }
  return complete;
}
