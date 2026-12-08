import { asE2eeApiError } from "../api-errors";
import { digestBytes, rosterDigest } from "../digests";
import type { ApiE2eeDevice } from "../api-types";
import type { E2eeUntrustedDevice } from "../types";
import type { WasmCommitOps } from "../wasm-types";
import { claimedDevices, claimKeyPackages, isUsableDevice } from "./claims";
import { canonicalSelfGroup } from "./self-groups";
import {
  knownOlderClient,
  saveSelfGroupClaims,
  selfGroupPackages,
  reserveSelfGroupClaim,
} from "./self-group-claims";
import { submitCommit, type CommitIntent, type CommitOutcome } from "./commit";
import {
  isActive,
  ownDeviceKey,
  requireMls,
  type EngineContext,
} from "./context";
import { RetryableError } from "./errors";
import {
  computeRequiredChanges,
  type DeviceStatus,
  type RequiredChanges,
} from "./required-changes";
import { isIgnoredPqKey } from "./pq-pins";
import { sleep } from "./runtime";
import type { GroupRuntime } from "./store";
import { catchUpGroup } from "./sync";
import {
  deviceTrust,
  isIgnoredDevice,
  onlyTrustedPackages,
  pinLeavesOnFirstSighting,
} from "./trust";

/** 8.2-8.5: required changes, stalls, self-updates, device adds, roster repair. */

const STALL_MS = 20_000;
export const STALL_RETRY_MS = 5_000;
export const MAX_LEAVES_PER_COMMIT = 200;
const OTHER_ADD_MIN_MS = 5_000;
const OTHER_ADD_SPAN_MS = 25_000;
const ROSTER_SPAN_MS = 10_000;

const isNetworkish = (error: unknown): boolean => {
  if (error instanceof RetryableError) {
    return true;
  }
  const apiError = asE2eeApiError(error);
  return (
    apiError !== null &&
    (apiError.status === 0 || apiError.status >= 500 || apiError.status === 429)
  );
};

/**
 * Member device statuses for this device's own proposals. A device the
 * server does not find is left out and listed in `unknown`: "not found"
 * alone is no reason to remove a leaf (it may be a lookup that is not up to
 * date), so it is checked again on a later pass instead.
 */
async function deviceStatuses(
  ctx: EngineContext,
  runtime: GroupRuntime
): Promise<{ statuses: Map<string, DeviceStatus>; unknown: Set<string> }> {
  const statuses = new Map<string, DeviceStatus>();
  const unknown = new Set<string>();
  for (const member of runtime.record.members) {
    const device = await ctx.directory.getDevice(member.deviceKey);
    if (!device) {
      unknown.add(member.deviceKey);
      continue;
    }
    const revoked =
      device.revoked_at !== null &&
      (await ctx.directory.revocationState(device)) === "verified";
    statuses.set(member.deviceKey, {
      revoked,
      expiresAt: device.grant.expires_at * 1000,
      badGrant: false,
    });
  }
  return { statuses, unknown };
}

/**
 * Leaves whose grant failed when this device joined, checked again now: a
 * leaf whose device the server does not find, or that now passes, is not
 * removed by this device (others may still remove it under the shared rules).
 */
async function confirmedBadGrants(
  ctx: EngineContext,
  runtime: GroupRuntime,
  unknown: ReadonlySet<string>
): Promise<Set<string>> {
  const out = new Set<string>();
  for (const key of runtime.record.badGrants) {
    const member = runtime.record.members.find((m) => m.deviceKey === key);
    if (!member || unknown.has(key)) {
      continue;
    }
    // One at a time: a lookup that cannot complete throws (RetryableError)
    // and ends the pass before any further lookups start.
    const check = await ctx.directory.checkLeaf(
      { device_key: key, identity: member.identity, leaf: member.leaf },
      ctx.now()
    );
    if (!check.ok && check.reason !== "unknown-device") {
      out.add(key);
    }
  }
  return out;
}

const untrustedEntry = (
  device: ApiE2eeDevice,
  reason: E2eeUntrustedDevice["reason"]
): E2eeUntrustedDevice => ({
  profileId: device.profile_id,
  deviceKey: device.device_key.toLowerCase(),
  wallet: device.grant.wallet.toLowerCase(),
  reason,
});

/**
 * Trusted active devices per member principal that are not leaves yet
 * (engine/trust.ts); the others are listed for "Add device" unless ignored.
 * A leaf has no add to decide, so a member whose devices are all leaves
 * costs no grant check, and no post-quantum record read after the one that
 * judges their enrolment when they are first seen (trust.ts
 * `pinFirstSighting`). A member whose first sighting waits (no
 * post-quantum answer in this run so far, or a record that can't be read
 * now) is treated like a record that can't be read: nothing of theirs is
 * added this pass, and what was shown for their devices stays.
 */
async function activeDevices(
  ctx: EngineContext,
  runtime: GroupRuntime,
  onlyOwn: boolean
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const principals = new Set(
    runtime.record.members
      .map((member) => member.profileId)
      .filter(
        (id): id is string => id !== null && (!onlyOwn || id === ctx.profileId)
      )
  );
  const leaves = new Set(runtime.record.members.map((m) => m.deviceKey));
  const waiting = new Set(
    await pinLeavesOnFirstSighting(
      ctx,
      runtime.record.members.filter(
        (member) =>
          member.profileId !== null && principals.has(member.profileId)
      )
    )
  );
  for (const profileId of principals) {
    const keys: string[] = [];
    const untrusted: E2eeUntrustedDevice[] = [];
    for (const device of await ctx.directory.getProfileDevices(profileId)) {
      const key = device.device_key.toLowerCase();
      if (
        leaves.has(key) ||
        device.profile_id !== profileId ||
        !(await isUsableDevice(ctx, device))
      ) {
        continue;
      }
      // A record that can't be read now (post-quantum or device), or a
      // first sighting that waits, leaves this device out of this pass: it
      // is not added, it keeps what was shown for it, and the rest of the
      // pass, sends included, goes on.
      const trust = waiting.has(profileId)
        ? null
        : await deviceTrust(ctx, device).catch((error: unknown) => {
            if (error instanceof RetryableError) {
              return null;
            }
            throw error;
          });
      if (trust === null) {
        const shown = ctx.store.findUntrusted(key);
        if (shown?.profileId === profileId) {
          untrusted.push(shown);
        }
      } else if (trust === "trusted") {
        keys.push(key);
      } else if (
        !isIgnoredDevice(ctx, key) &&
        !(trust === "pq-new-key" && isIgnoredPqKey(ctx, profileId))
      ) {
        untrusted.push(untrustedEntry(device, trust));
      }
    }
    out.set(profileId, keys);
    ctx.store.setUntrusted(profileId, untrusted);
  }
  return out;
}

/** Required changes plus the leaves the server did not find this pass. */
type GroupChanges = RequiredChanges & { unknownDevices: string[] };

export async function groupChanges(
  ctx: EngineContext,
  runtime: GroupRuntime,
  options: { onlyOwnAdds: boolean }
): Promise<GroupChanges> {
  const record = runtime.record;
  const { statuses, unknown } = await deviceStatuses(ctx, runtime);
  const changes = computeRequiredChanges({
    now: ctx.now(),
    ownDeviceKey: ownDeviceKey(ctx),
    ownProfileId: ctx.profileId,
    ownIsAdmin: record.metadata.admins.includes(ctx.profileId),
    joinedAt: record.joinedAt,
    members: record.members,
    leaving: new Set(record.leaving),
    badGrants: await confirmedBadGrants(ctx, runtime, unknown),
    deviceStatus: statuses,
    activity: record.activity,
    lastSelfUpdateAt: record.lastSelfUpdateAt,
    selfUpdateRequested: record.selfUpdateRequested,
    activeDevices: await activeDevices(ctx, runtime, options.onlyOwnAdds),
  });
  return { ...changes, unknownDevices: [...unknown] };
}

export type Planner = (
  runtime: GroupRuntime
) => CommitIntent | null | Promise<CommitIntent | null>;

/**
 * Planner for required changes: removals, adds (own always; others when
 * `includeOtherAdds`) and, when `allowSelfUpdate`, a due self-update.
 */
export function requiredChangesPlanner(options: {
  ctx: EngineContext;
  includeOtherAdds: boolean;
  allowSelfUpdate: boolean;
}): Planner {
  const { ctx } = options;
  return async (runtime) => {
    const changes = await groupChanges(ctx, runtime, {
      onlyOwnAdds: !options.includeOtherAdds,
    });
    const removals = [...changes.strictRemovals, ...changes.idleRemovals];
    const selfGroup = runtime.record.metadata.kind === "self";
    // Siblings are added to the canonical self group only (the others are
    // left once it holds everyone), and not while known to run an older
    // client.
    const addsHere =
      !selfGroup || canonicalSelfGroup(ctx)?.record.g === runtime.record.g;
    const addTargets = new Map<string, string[]>();
    const adds = [
      ...changes.ownAdds
        .filter(
          (deviceKey) =>
            addsHere && (!selfGroup || !knownOlderClient(ctx, deviceKey))
        )
        .map((deviceKey) => ({
          profileId: ctx.profileId,
          deviceKey,
        })),
      ...(options.includeOtherAdds ? changes.otherAdds : []),
    ].slice(0, MAX_LEAVES_PER_COMMIT);
    for (const add of adds) {
      addTargets.set(add.profileId, [
        ...(addTargets.get(add.profileId) ?? []),
        add.deviceKey,
      ]);
    }
    // Self groups claim within their budget (self-group-claims.ts); with it
    // spent, their adds wait for a later pass.
    const mayClaim =
      addTargets.size > 0 && (!selfGroup || (await reserveSelfGroupClaim(ctx)));
    const claimed = mayClaim
      ? await claimKeyPackages(
          ctx,
          [...addTargets].map(([profile_id, device_keys]) => ({
            profile_id,
            device_keys,
          })),
          runtime.record.g
        ).catch((error: unknown) => {
          // Past the claim limit a self group adds nobody this pass (and
          // claims nothing more until the server's window ends).
          if (
            selfGroup &&
            asE2eeApiError(error)?.code === "E2EE_RATE_LIMITED"
          ) {
            return null;
          }
          throw error;
        })
      : null;
    const ops: WasmCommitOps = {};
    if (removals.length > 0) {
      ops.remove_device_keys = removals;
      // Leave proposals ride along by reference (the store is then empty).
      ops.include_pending_proposals = runtime.record.leaving.length > 0;
    }
    // The claimed record must still be trusted, not just the listed one.
    const trusted = await onlyTrustedPackages(ctx, claimed?.packages ?? []);
    const packages = selfGroup
      ? await selfGroupPackages(ctx, trusted, runtime.record.g)
      : trusted;
    if (selfGroup && mayClaim) {
      await saveSelfGroupClaims(ctx);
    }
    if (packages.length > 0) {
      ops.add_key_packages = packages.map((item) => item.keyPackage);
    }
    const selfUpdate = options.allowSelfUpdate && changes.selfUpdateDue;
    if (Object.keys(ops).length === 0 && !selfUpdate) {
      return null;
    }
    if (selfUpdate && removals.length === 0) {
      ops.self_update = true;
    }
    return { ops, claimed: claimedDevices(packages) };
  };
}

type CommitRun =
  | { kind: "done"; seq: number | null }
  | { kind: "delayed" }
  | { kind: "rejected"; code: string | null };

export function clearStallFor(
  ctx: EngineContext,
  runtime: GroupRuntime | undefined
): void {
  if (!runtime) {
    return;
  }
  // A failing send owns its stall while something is left to send: only the
  // send loop (flushOnce) clears it. An outbox emptied by catch-up (the send
  // landed after all) releases it here.
  if (runtime.outbox.size === 0) {
    runtime.sendFailingSince = null;
  }
  runtime.stallSince = runtime.sendFailingSince;
  if (runtime.sendFailingSince === null && runtime.record.delayed) {
    runtime.record.delayed = false;
    ctx.store.touch(runtime.record.g);
  }
}

/**
 * The send loop found nothing to send: catch-up can empty the outbox while
 * it sleeps, so a failing send no longer holds the stall (a stuck commit
 * still does).
 */
export function releaseSendStallIfIdle(
  ctx: EngineContext,
  runtime: GroupRuntime | undefined
): void {
  if (
    runtime?.outbox.size === 0 &&
    runtime.sendFailingSince !== null &&
    !runtime.commitFailing
  ) {
    clearStallFor(ctx, runtime);
  }
}

/** Tracks whether commits are failing; refreshes a delayed reason it moves. */
function setCommitFailing(
  ctx: EngineContext,
  runtime: GroupRuntime | undefined,
  failing: boolean
): void {
  if (!runtime || runtime.commitFailing === failing) {
    return;
  }
  runtime.commitFailing = failing;
  if (runtime.record.delayed) {
    ctx.store.touch(runtime.record.g);
  }
}

type AttemptOutcome = CommitOutcome | { kind: "noop" };

async function commitAttempt(
  ctx: EngineContext,
  g: string,
  planner: Planner
): Promise<AttemptOutcome> {
  return ctx.queue.run(async () => {
    const runtime = ctx.store.groups.get(g);
    if (!isActive(runtime)) {
      return { kind: "noop" };
    }
    try {
      await catchUpGroup(ctx, runtime);
      if (!isActive(runtime)) {
        return { kind: "noop" };
      }
      const intent = await planner(runtime);
      return intent
        ? await submitCommit(ctx, runtime, intent)
        : { kind: "noop" };
    } catch (error) {
      if (isNetworkish(error)) {
        return { kind: "failed" };
      }
      throw error;
    }
  });
}

const backoffMs = (ctx: EngineContext, attempt: number): number =>
  Math.min(STALL_RETRY_MS, 250 * 2 ** attempt) * (0.5 + ctx.random() / 2);

/** Notes a failed attempt; returns true once the 20 s stall rule trips. */
export function noteStallFor(
  ctx: EngineContext,
  runtime: GroupRuntime | undefined
): boolean {
  if (!runtime) {
    return false;
  }
  const now = ctx.now();
  runtime.stallSince ??= now;
  if (now - runtime.stallSince < STALL_MS) {
    return false;
  }
  if (!runtime.record.delayed) {
    runtime.record.delayed = true;
    ctx.store.touch(runtime.record.g);
  }
  return true;
}

/**
 * 8.3: catch up, plan and submit until the commit is sequenced, nothing is
 * left to do, or the stall rule trips (then a background retry is armed).
 */
export async function runGroupCommit(
  ctx: EngineContext,
  g: string,
  planner: Planner,
  onDelayed: () => void
): Promise<CommitRun> {
  let attempt = 0;
  let conflicts = 0;
  for (;;) {
    const outcome = await commitAttempt(ctx, g, planner);
    const runtime = ctx.store.groups.get(g);
    if (outcome.kind === "ok" || outcome.kind === "noop") {
      setCommitFailing(ctx, runtime, false);
      clearStallFor(ctx, runtime);
      return { kind: "done", seq: outcome.kind === "ok" ? outcome.seq : null };
    }
    if (outcome.kind === "rejected") {
      setCommitFailing(ctx, runtime, false);
      clearStallFor(ctx, runtime);
      return { kind: "rejected", code: outcome.code };
    }
    if (outcome.kind === "conflict") {
      conflicts += 1;
      if (conflicts === 1) {
        continue; // First 409: catch up and retry at once.
      }
    }
    setCommitFailing(ctx, runtime, true);
    if (noteStallFor(ctx, runtime)) {
      onDelayed();
      return { kind: "delayed" };
    }
    await sleep(ctx.scheduler, backoffMs(ctx, attempt));
    attempt += 1;
  }
}

// ---------------------------------------------------------------------------
// Roster repair (8.5)
// ---------------------------------------------------------------------------

export async function repairRoster(
  ctx: EngineContext,
  runtime: GroupRuntime
): Promise<void> {
  const record = runtime.record;
  if (!isActive(runtime) || record.pendingCommit) {
    return;
  }
  record.rosterCheckNeeded = false;
  const group = await ctx.api.getGroup(record.g, ownDeviceKey(ctx));
  if (group.epoch !== record.epoch) {
    record.rosterCheckNeeded = true;
    return;
  }
  const changes = await groupChanges(ctx, runtime, { onlyOwnAdds: true });
  // A leaf the server does not know is left out of the signed roster, as
  // before; it stays a leaf until a removal with a reason.
  const excluded = new Set([
    ...changes.strictRemovals,
    ...changes.unknownDevices,
  ]);
  const leaves = record.members
    .map((member) => member.deviceKey)
    .filter((key) => !excluded.has(key));
  const server = new Set(
    group.roster.map((entry) => entry.device_key.toLowerCase())
  );
  const matches =
    leaves.length === server.size && leaves.every((key) => server.has(key));
  if (matches) {
    return;
  }
  const mls = requireMls(ctx);
  const signed = mls.signRoster(record.g, leaves);
  const digest = digestBytes(rosterDigest(record.g, signed.epoch, leaves));
  if (!mls.verifyEd25519(record.commitKey, digest, signed.signature)) {
    console.warn("E2EE: roster signature does not match the local digest");
  }
  try {
    await ctx.api.repairRoster(record.g, {
      epoch: signed.epoch,
      device_keys: leaves,
      requester_device_key: ownDeviceKey(ctx),
      signature: signed.signature,
    });
  } catch (error) {
    if (isNetworkish(error)) {
      record.rosterCheckNeeded = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Scheduling helpers
// ---------------------------------------------------------------------------

export const otherAddDelayMs = (ctx: EngineContext): number =>
  OTHER_ADD_MIN_MS + Math.floor(ctx.random() * OTHER_ADD_SPAN_MS);

export const rosterDelayMs = (ctx: EngineContext): number =>
  Math.floor(ctx.random() * ROSTER_SPAN_MS);
