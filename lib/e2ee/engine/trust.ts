import type { ApiE2eeDevice } from "../api-types";
import { parseCredentialIdentity } from "../grant";
import type { StoredTrust } from "../records";
import type { E2eeUntrustedDevice } from "../types";
import type { ClaimedPackage } from "./claims";
import { checkpoint, type EngineContext } from "./context";
import {
  pqCutoffPassed,
  pqMayRevoke,
  pqSnapshotVerdict,
  pqVerdict,
  type PqVerdict,
} from "./pq-pins";

/**
 * Trust on first use for device owners. The delivery service decides which
 * profile a device is listed under, and a device grant is signed by a wallet
 * without naming the profile. So the wallets that signed a person's devices
 * are pinned the first time this profile sees that person, and afterwards
 * only devices signed by a pinned wallet are added automatically. A device
 * signed by any other wallet, or by a contract wallet whose signature could
 * not be checked here, waits for the user's explicit "Add device".
 *
 * The user's own profile is never trusted on first sighting: another own
 * device is added automatically only when signed by this device's wallet or
 * by a wallet the user added (`ownWallets`). The wallets seen for the own
 * profile are still pinned, but only to judge revocations, as before.
 *
 * Post-quantum device approval (D258(b), contract section 5 and v1.3
 * section 11, engine/pq-pins.ts) comes first: for a person with a pinned
 * enrolment a device is trusted only when approved under it (wallet pins
 * and "Add device" no longer count, nor do they while the server's
 * post-quantum answer is missing); a person whose key waits for the user's
 * accept has no trusted device; past the cutoff a person with no enrolment
 * has none either. Before the cutoff a person with no enrolment keeps the
 * rules above.
 */

type DeviceTrust = "trusted" | E2eeUntrustedDevice["reason"];

/** Bounds the explicit approve/ignore lists kept per profile. */
const MAX_DEVICE_DECISIONS = 500;
/** Bounds the wallets pinned per person (oldest dropped first). */
const MAX_PINNED_WALLETS = 16;

const emptyTrust = (): StoredTrust => ({
  wallets: {},
  approved: [],
  ignored: [],
  ownWallets: [],
});

/**
 * A trust record written before own-device trust became explicit has no
 * `ownWallets`: the wallets it pinned for this profile then are kept as
 * `legacyOwnWallets`, which only judge this device's own revocation.
 * Records written since always carry `ownWallets`, so pins first-sighted
 * later never count there.
 */
function normalizeTrust(trust: StoredTrust, profileId: string): StoredTrust {
  if (trust.ownWallets !== undefined) {
    return trust;
  }
  return {
    ...trust,
    ownWallets: [],
    legacyOwnWallets: [...(trust.wallets[profileId] ?? [])],
  };
}

const trustOf = (ctx: EngineContext): StoredTrust =>
  ctx.device?.trust
    ? normalizeTrust(ctx.device.trust, ctx.profileId)
    : emptyTrust();

const storedPins = (ctx: EngineContext, profileId: string): string[] =>
  trustOf(ctx).wallets[profileId] ?? [];

/** Adds `key` as the newest entry (moving it if present), keeping `max`. */
const remember = (
  list: readonly string[],
  key: string,
  max: number = MAX_DEVICE_DECISIONS
): string[] => [...list.filter((item) => item !== key), key].slice(-max);

/** Whether this profile has seen (and pinned) `profileId` before. */
export const hasPinnedWallets = (
  ctx: EngineContext,
  profileId: string
): boolean => storedPins(ctx, profileId).length > 0;

/** Pinned wallets of `profileId`; our own device's wallet always counts. */
export function isPinnedWallet(
  ctx: EngineContext,
  profileId: string,
  wallet: string
): boolean {
  const key = wallet.toLowerCase();
  if (profileId === ctx.profileId && ctx.device?.wallet.toLowerCase() === key) {
    return true;
  }
  return storedPins(ctx, profileId).includes(key);
}

/** Wallets the user trusts for this profile's own devices (never first-sighted). */
function isOwnWallet(ctx: EngineContext, wallet: string): boolean {
  const key = wallet.toLowerCase();
  return (
    ctx.device?.wallet.toLowerCase() === key ||
    (trustOf(ctx).ownWallets ?? []).includes(key)
  );
}

/**
 * Whether a device of `profileId` signed by `wallet` may be added without
 * asking: pinned for another person, an own wallet for this profile.
 */
export function isTrustedWallet(
  ctx: EngineContext,
  profileId: string,
  wallet: string
): boolean {
  return profileId === ctx.profileId
    ? isOwnWallet(ctx, wallet)
    : isPinnedWallet(ctx, profileId, wallet);
}

const isApproved = (ctx: EngineContext, deviceKey: string): boolean =>
  trustOf(ctx).approved.includes(deviceKey.toLowerCase());

/**
 * The trust the post-quantum rule decides for a device of `profileId`, or
 * null when today's rules apply (a person with no enrolment before the
 * cutoff, which is every person on a server that never had device
 * approval).
 */
export function pqDeviceTrust(
  ctx: EngineContext,
  profileId: string,
  verdict: PqVerdict
): DeviceTrust | null {
  switch (verdict.kind) {
    case "pinned":
      return verdict.approved ? "trusted" : "pq-unapproved";
    case "needs-accept":
      return "pq-new-key";
    case "not-enrolled":
      return pqCutoffPassed(ctx, profileId) ? "pq-not-enrolled" : null;
  }
}

/** The post-quantum trust from the cached record only (no I/O). */
const pqSnapshotTrust = (
  ctx: EngineContext,
  profileId: string,
  deviceKey: string
): DeviceTrust | null =>
  pqDeviceTrust(ctx, profileId, pqSnapshotVerdict(ctx, profileId, deviceKey));

/**
 * Whether this device trusts a member device for its owner (roster and
 * notices). Before anything is pinned for another person, `firstSighting`
 * says which wallets their first sighting would pin (when omitted, all).
 * Synchronous: the post-quantum rule reads the cached record; without one,
 * a person with a pinned enrolment is not trusted (v1.3 section 11.3).
 */
export function isTrustedMemberDevice(
  ctx: EngineContext,
  member: { profileId: string; deviceKey: string; wallet: string | null },
  firstSighting?: ReadonlySet<string>
): boolean {
  const pq = pqSnapshotTrust(ctx, member.profileId, member.deviceKey);
  if (pq !== null) {
    return pq === "trusted";
  }
  if (isApproved(ctx, member.deviceKey)) {
    return true;
  }
  if (member.wallet === null) {
    return false;
  }
  const wallet = member.wallet.toLowerCase();
  if (
    member.profileId !== ctx.profileId &&
    !hasPinnedWallets(ctx, member.profileId)
  ) {
    return firstSighting?.has(wallet) ?? true;
  }
  return isTrustedWallet(ctx, member.profileId, wallet);
}

/**
 * Another device of this profile that this device does not add until the
 * user adds it. Synchronous: `verified` is the grant check already made.
 */
export function ownDeviceNeedsApproval(
  ctx: EngineContext,
  device: ApiE2eeDevice,
  verified: boolean
): boolean {
  const key = device.device_key.toLowerCase();
  if (key === ctx.device?.deviceKey || device.revoked_at !== null) {
    return false;
  }
  const pq = pqSnapshotTrust(ctx, ctx.profileId, key);
  if (pq !== null) {
    return pq !== "trusted";
  }
  return (
    classifyDevice({
      approved: isApproved(ctx, key),
      verified,
      pinned: isOwnWallet(ctx, device.grant.wallet),
    }) !== "trusted"
  );
}

/**
 * A revoker this device trusts for its own revocation: another device of
 * this profile that the user added, or signed by an own wallet (or by one
 * pinned for this profile before own wallets existed). A device the user
 * chose to ignore never is, whatever its wallet. Its grant is checked
 * separately at the revocation time.
 */
export const isTrustedOwnRevoker = (
  ctx: EngineContext,
  revoker: ApiE2eeDevice
): boolean =>
  revoker.profile_id === ctx.profileId &&
  !trustOf(ctx).ignored.includes(revoker.device_key.toLowerCase()) &&
  (isApproved(ctx, revoker.device_key) ||
    isOwnWallet(ctx, revoker.grant.wallet) ||
    (trustOf(ctx).legacyOwnWallets ?? []).includes(
      revoker.grant.wallet.toLowerCase()
    ));

/** `trust` (of `profileId`) with `wallet` added to the own wallets. */
export function withOwnWallet(
  trust: StoredTrust | undefined,
  wallet: string,
  profileId: string
): StoredTrust {
  const base = trust ? normalizeTrust(trust, profileId) : emptyTrust();
  return {
    ...base,
    ownWallets: remember(
      base.ownWallets ?? [],
      wallet.toLowerCase(),
      MAX_PINNED_WALLETS
    ),
  };
}

export function classifyDevice(input: {
  approved: boolean;
  verified: boolean;
  pinned: boolean;
}): DeviceTrust {
  if (input.approved) {
    return "trusted";
  }
  if (!input.verified) {
    return "unverified";
  }
  return input.pinned ? "trusted" : "new-wallet";
}

/**
 * Trust of a device whose grant is acceptable (caller checked `ok`). The
 * post-quantum rule reads its owner's record first (and pins a first
 * enrolment).
 */
export async function deviceTrust(
  ctx: EngineContext,
  device: ApiE2eeDevice
): Promise<DeviceTrust> {
  const pq = pqDeviceTrust(
    ctx,
    device.profile_id,
    await pqVerdict(ctx, device.profile_id, device.device_key)
  );
  if (pq !== null) {
    return pq;
  }
  const verification = await ctx.directory.verify(device);
  return classifyDevice({
    approved: isApproved(ctx, device.device_key),
    verified: verification.verified,
    pinned: isTrustedWallet(ctx, device.profile_id, device.grant.wallet),
  });
}

export const isIgnoredDevice = (
  ctx: EngineContext,
  deviceKey: string
): boolean => trustOf(ctx).ignored.includes(deviceKey.toLowerCase());

/** Persists the trust record with the device (no WASM export). */
async function saveTrust(ctx: EngineContext, next: StoredTrust): Promise<void> {
  const device = ctx.device;
  if (!device) {
    return;
  }
  device.trust = next;
  await checkpoint(ctx, { device, skipWasm: true });
  // Revocations are judged against pinned wallets; judge them again.
  ctx.directory.resetRevocations();
  // Member snapshots show whether each device is trusted.
  ctx.store.touch();
}

/**
 * First sighting: a person with no pinned wallet yet gets the wallets of the
 * given verified devices pinned. People already pinned are left unchanged.
 * Pins for this profile itself only judge revocations (see the header):
 * they never make an own device trusted.
 */
export async function pinFirstSighting(
  ctx: EngineContext,
  sightings: readonly { profileId: string; wallet: string }[]
): Promise<void> {
  const fresh = new Map<string, Set<string>>();
  for (const { profileId, wallet } of sightings) {
    if (hasPinnedWallets(ctx, profileId)) {
      continue;
    }
    const wallets = fresh.get(profileId) ?? new Set<string>();
    wallets.add(wallet.toLowerCase());
    fresh.set(profileId, wallets);
  }
  if (fresh.size === 0) {
    return;
  }
  const trust = trustOf(ctx);
  const wallets = { ...trust.wallets };
  for (const [profileId, set] of fresh) {
    // Insertion order, newest last, so the cap drops the oldest pins.
    wallets[profileId] = [...set].slice(-MAX_PINNED_WALLETS);
  }
  await saveTrust(ctx, { ...trust, wallets });
}

/**
 * "Add device": pins the device's wallet for its owner and approves it. For
 * this profile's own devices the wallet becomes an own wallet too.
 */
export async function approveDevice(
  ctx: EngineContext,
  device: { profileId: string; deviceKey: string; wallet: string }
): Promise<void> {
  const current = trustOf(ctx);
  const trust =
    device.profileId === ctx.profileId
      ? withOwnWallet(current, device.wallet, ctx.profileId)
      : current;
  const key = device.deviceKey.toLowerCase();
  const wallet = device.wallet.toLowerCase();
  const pins = trust.wallets[device.profileId] ?? [];
  await saveTrust(ctx, {
    ...trust,
    wallets: {
      ...trust.wallets,
      [device.profileId]: remember(pins, wallet, MAX_PINNED_WALLETS),
    },
    approved: remember(trust.approved, key),
    ignored: trust.ignored.filter((item) => item !== key),
  });
  if (device.profileId === ctx.profileId) {
    refreshOwnApprovals(ctx);
  }
}

/**
 * Re-reads, for every listed device of this profile, whether it needs
 * approval and whether this device may revoke it, after the post-quantum
 * record changed. Leaves the list alone when a GET /e2ee/me replaced it
 * meanwhile.
 */
export async function refreshOwnDeviceApprovals(
  ctx: EngineContext
): Promise<void> {
  const listed = ctx.store.devices;
  const registered = ctx.device?.registered === true;
  let changed = false;
  const next: typeof listed = [];
  for (const info of listed) {
    const record = ctx.directory.cached(info.deviceKey);
    if (!record || info.isThisDevice || !registered) {
      next.push(info);
      continue;
    }
    const usable =
      record.revoked_at === null && (await ctx.directory.verify(record)).ok;
    const needsApproval =
      usable && ownDeviceNeedsApproval(ctx, record, info.verified);
    const canRevoke = pqMayRevoke(ctx, info.deviceKey);
    if (
      needsApproval === (info.needsApproval ?? false) &&
      canRevoke === (info.canRevoke ?? true)
    ) {
      next.push(info);
      continue;
    }
    changed = true;
    const { canRevoke: _previous, ...rest } = info;
    next.push({
      ...rest,
      needsApproval,
      ...(canRevoke ? {} : { canRevoke: false }),
    });
  }
  if (changed && ctx.store.devices === listed) {
    ctx.store.devices = next;
    ctx.store.touch();
  }
}

/** Re-reads which listed own devices need approval (no I/O). */
function refreshOwnApprovals(ctx: EngineContext): void {
  ctx.store.devices = ctx.store.devices.map((info) => {
    const record = ctx.directory.cached(info.deviceKey);
    if (!info.needsApproval || !record) {
      return info;
    }
    return {
      ...info,
      needsApproval: ownDeviceNeedsApproval(ctx, record, info.verified),
    };
  });
  ctx.store.touch();
}

/**
 * The device "Add device" approves: one a chat lists as untrusted, or
 * another device of this profile that the device list shows as needing
 * approval (so it can be added before any chat exists).
 */
export function findApprovalTarget(
  ctx: EngineContext,
  deviceKey: string
): { profileId: string; deviceKey: string; wallet: string } | null {
  const key = deviceKey.toLowerCase();
  const listed = ctx.store.findUntrusted(key);
  if (listed) {
    return listed;
  }
  const shown = ctx.store.devices.some(
    (device) => device.deviceKey === key && device.needsApproval === true
  );
  const record = ctx.directory.cached(key);
  if (!shown || record?.profile_id !== ctx.profileId) {
    return null;
  }
  return {
    profileId: record.profile_id,
    deviceKey: key,
    wallet: record.grant.wallet.toLowerCase(),
  };
}

/** "Ignore": keeps the device out and stops showing its notice. */
export async function ignoreUntrustedDevice(
  ctx: EngineContext,
  deviceKey: string
): Promise<void> {
  const trust = trustOf(ctx);
  await saveTrust(ctx, {
    ...trust,
    ignored: remember(trust.ignored, deviceKey.toLowerCase()),
  });
}

/**
 * Leaves already in a group were checked when they joined it; a member seen
 * here for the first time pins the wallets of their verified leaves.
 */
export async function pinLeavesOnFirstSighting(
  ctx: EngineContext,
  members: readonly {
    deviceKey: string;
    profileId: string | null;
    identity: string;
  }[]
): Promise<void> {
  const sightings: { profileId: string; wallet: string }[] = [];
  for (const member of members) {
    const profileId = member.profileId;
    if (profileId === null || hasPinnedWallets(ctx, profileId)) {
      continue;
    }
    const credential = parseCredentialIdentity(member.identity);
    const device = await ctx.directory.getDevice(member.deviceKey);
    if (
      !credential ||
      device?.profile_id !== profileId ||
      device.revoked_at !== null ||
      device.grant.wallet.toLowerCase() !== credential.wallet
    ) {
      continue;
    }
    if ((await ctx.directory.verify(device)).verified) {
      sightings.push({ profileId, wallet: credential.wallet });
    }
  }
  await pinFirstSighting(ctx, sightings);
}

/** The claimed KeyPackages whose devices are trusted. */
export async function onlyTrustedPackages(
  ctx: EngineContext,
  packages: readonly ClaimedPackage[]
): Promise<ClaimedPackage[]> {
  const out: ClaimedPackage[] = [];
  for (const item of packages) {
    if ((await deviceTrust(ctx, item.device)) === "trusted") {
      out.push(item);
    }
  }
  return out;
}

/**
 * KeyPackages a new chat or new members may add: people seen for the first
 * time pin the wallets of their verified devices, then only trusted devices
 * remain.
 */
export async function trustedPackages(
  ctx: EngineContext,
  packages: readonly ClaimedPackage[]
): Promise<ClaimedPackage[]> {
  const sightings: { profileId: string; wallet: string }[] = [];
  for (const item of packages) {
    if ((await ctx.directory.verify(item.device)).verified) {
      sightings.push({
        profileId: item.device.profile_id,
        wallet: item.device.grant.wallet,
      });
    }
  }
  await pinFirstSighting(ctx, sightings);
  return onlyTrustedPackages(ctx, packages);
}
