import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Ended permissions stay listed this long, collapsed. */
const DEVICE_HISTORY_WINDOW_MS = 30 * DAY_MS;

export type DevicePlatform = "web" | "desktop" | "phone";

export type PermissionStatus = "active" | "expired" | "revoked";

/** An encrypted-DMs device, from the engine or from `e2ee/me`. */
export interface EncryptedDeviceInput {
  readonly deviceKey: string;
  readonly label: string;
  readonly platform: DevicePlatform;
  readonly createdAt: number;
  readonly lastSeenAt: number | null;
  readonly expiresAt: number;
  readonly revokedAt: number | null;
  readonly isThisDevice: boolean;
  readonly verified: boolean;
  /** The signed-posts grant this device shares (a combined grant), if any. */
  readonly grantId: string | null;
}

export interface DevicePermission {
  readonly status: PermissionStatus;
  readonly expiresAt: number;
  readonly endedAt: number | null;
}

/** One device key: a browser or app, with each permission it holds. */
export interface SecurityDevice {
  /** The signed-posts grant id, else the encrypted-DMs device key. */
  readonly id: string;
  readonly label: string;
  readonly platform: DevicePlatform;
  readonly isThisDevice: boolean;
  readonly signedPosts: DevicePermission | null;
  readonly encryptedDms: DevicePermission | null;
  readonly grant: ApiDeviceGrant | null;
  readonly encryptedDevice: EncryptedDeviceInput | null;
  readonly createdAt: number;
  /** Later of the grant's last use and the device's last-seen time. */
  readonly lastActiveAt: number | null;
  /** The earliest expiry among its active permissions. */
  readonly expiresAt: number | null;
  /** When its last permission ended; null while one is active. */
  readonly endedAt: number | null;
  readonly wallet: string | null;
  /** The wallet signature of its encrypted-DMs device couldn't be checked. */
  readonly unverified: boolean;
  /**
   * This browser only: signed posts it holds through a grant that belongs to
   * another encrypted-DM device (sharedWith names it). The card shows them
   * on, as the account status does, but revoking this browser leaves them:
   * that grant's revoke would end the other device's encrypted DMs too.
   */
  readonly sharedSignedPosts?: {
    readonly permission: DevicePermission;
    readonly sharedWith: string;
  } | null;
}

export interface ClassifiedDevices {
  readonly thisDevice: SecurityDevice | null;
  readonly otherDevices: readonly SecurityDevice[];
  /**
   * Same name as this device, no key this browser holds, and no activity
   * since this device was set up: usually this browser before it lost its
   * saved keys.
   */
  readonly earlierSetups: readonly SecurityDevice[];
  /** Ended in the last 30 days, newest first. */
  readonly history: readonly SecurityDevice[];
  /** Ended earlier than that; counted, not listed. */
  readonly olderHistoryCount: number;
}

export interface ClassifyDevicesInput {
  readonly grants: readonly ApiDeviceGrant[];
  readonly encryptedDevices: readonly EncryptedDeviceInput[];
  /** Lowercase public keys this browser holds for signed posts. */
  readonly ownSigningKeys: readonly string[];
  /**
   * This browser's encrypted-DMs device key from its own storage (with or
   * without a running engine); its device is this browser's.
   */
  readonly ownEncryptedDeviceKey?: string | null | undefined;
  readonly now: number;
}

const permissionOf = (
  expiresAt: number,
  revokedAt: number | null,
  now: number
): DevicePermission => {
  if (revokedAt !== null) {
    return { status: "revoked", expiresAt, endedAt: revokedAt };
  }
  return expiresAt > now
    ? { status: "active", expiresAt, endedAt: null }
    : { status: "expired", expiresAt, endedAt: expiresAt };
};

const latest = (...values: readonly (number | null | undefined)[]) => {
  const present = values.filter(
    (value): value is number => typeof value === "number"
  );
  return present.length > 0 ? Math.max(...present) : null;
};

/**
 * What a revoke of the device stops, and which copy its confirmation shows:
 * a confirmed revoke goes ahead only while this is unchanged.
 */
export const revokeScope = (device: SecurityDevice): string =>
  [
    device.signedPosts?.status === "active",
    device.encryptedDms?.status === "active",
    device.isThisDevice,
    device.encryptedDevice?.deviceKey.toLowerCase() ?? "",
    device.encryptedDevice?.isThisDevice === true,
  ].join(":");

/**
 * This browser's signed posts granted apart from its encrypted DMs: one
 * device made of two keys, so ending it takes two revokes.
 */
export const hasSeparateGrant = (device: SecurityDevice): boolean =>
  device.grant !== null &&
  device.encryptedDevice !== null &&
  device.encryptedDevice.grantId !== device.grant.id;

/** Whether either permission is still in force (not revoked or expired). */
export const isDeviceActive = (device: SecurityDevice) =>
  device.signedPosts?.status === "active" ||
  device.encryptedDms?.status === "active";

function buildDevice(
  grant: ApiDeviceGrant | null,
  encrypted: EncryptedDeviceInput | null,
  ownSigningKeys: ReadonlySet<string>,
  now: number
): SecurityDevice {
  const signedPosts = grant
    ? permissionOf(grant.expires_at, grant.revoked_at, now)
    : null;
  const encryptedDms = encrypted
    ? permissionOf(encrypted.expiresAt, encrypted.revokedAt, now)
    : null;
  const permissions = [signedPosts, encryptedDms].filter(
    (permission): permission is DevicePermission => permission !== null
  );
  const active = permissions.filter(({ status }) => status === "active");
  return {
    id: grant?.id ?? encrypted?.deviceKey ?? "",
    // The encrypted-DMs name is the one the owner can rename.
    label: encrypted?.label ?? grant?.device_label ?? "",
    platform: encrypted?.platform ?? "web",
    isThisDevice:
      encrypted?.isThisDevice === true ||
      (grant !== null && ownSigningKeys.has(grant.device_key.toLowerCase())),
    signedPosts,
    encryptedDms,
    grant,
    encryptedDevice: encrypted,
    createdAt: Math.min(
      grant?.created_at ?? Number.POSITIVE_INFINITY,
      encrypted?.createdAt ?? Number.POSITIVE_INFINITY
    ),
    lastActiveAt: latest(grant?.last_used_at, encrypted?.lastSeenAt),
    expiresAt:
      active.length > 0
        ? Math.min(...active.map(({ expiresAt }) => expiresAt))
        : null,
    endedAt:
      active.length > 0 ? null : latest(...permissions.map((p) => p.endedAt)),
    wallet: grant?.wallet ?? null,
    unverified: encrypted !== null && !encrypted.verified,
  };
}

/** Merges each grant with the encrypted-DMs device that shares it. */
function mergeDevices({
  grants,
  encryptedDevices: listed,
  ownSigningKeys,
  ownEncryptedDeviceKey,
  now,
}: ClassifyDevicesInput): SecurityDevice[] {
  const ownKeys = new Set(ownSigningKeys.map((key) => key.toLowerCase()));
  const ownDevice = ownEncryptedDeviceKey?.toLowerCase() ?? null;
  // The API list can't tell which device is this browser: the stored key
  // can, engine or not.
  const encryptedDevices = listed.map((device) =>
    !device.isThisDevice && device.deviceKey.toLowerCase() === ownDevice
      ? { ...device, isThisDevice: true }
      : device
  );
  const grantIds = new Set(grants.map((grant) => grant.id));
  // One device per grant; a second device claiming the same grant (which
  // shouldn't happen) is still listed on its own rather than lost.
  const byGrant = new Map<string, EncryptedDeviceInput>();
  const unmatched: EncryptedDeviceInput[] = [];
  for (const device of encryptedDevices) {
    const grantId = device.grantId;
    if (grantId !== null && grantIds.has(grantId) && !byGrant.has(grantId)) {
      byGrant.set(grantId, device);
    } else {
      unmatched.push(device);
    }
  }
  return [
    ...grants.map((grant) =>
      buildDevice(grant, byGrant.get(grant.id) ?? null, ownKeys, now)
    ),
    ...unmatched.map((device) => buildDevice(null, device, ownKeys, now)),
  ];
}

/** 1 for the encrypted device this browser's storage or engine names. */
const ownEncrypted = (device: SecurityDevice) =>
  device.encryptedDevice?.isThisDevice === true ? 1 : 0;

const byNewest = (a: SecurityDevice, b: SecurityDevice) =>
  (b.lastActiveAt ?? b.createdAt) - (a.lastActiveAt ?? a.createdAt);

/**
 * Sorts every device key of the profile into the groups of the Devices &
 * security tab. Pure: the same input always gives the same groups.
 */
export function classifyDevices(input: ClassifyDevicesInput): ClassifiedDevices {
  const devices = mergeDevices(input);
  const active = devices.filter(isDeviceActive);
  // This browser's encrypted device is the card; else the newest key it
  // holds (a newer posts-only key doesn't displace its encrypted device).
  const mine = active
    .filter((device) => device.isThisDevice)
    .toSorted(
      (a, b) => ownEncrypted(b) - ownEncrypted(a) || b.createdAt - a.createdAt
    );
  const pinned = mine[0] ?? null;
  // Signed posts set up apart from encrypted DMs leave this browser a
  // second, posts-only key: the card shows both permissions, and that key
  // isn't listed as another device. That also applies when the encrypted
  // device's own grant has no signed posts in force (none listed, or
  // revoked or expired).
  const ownPosts =
    pinned !== null &&
    pinned.encryptedDevice !== null &&
    pinned.signedPosts?.status !== "active"
      ? (mine.find(
          (device) =>
            device !== pinned &&
            device.encryptedDevice === null &&
            device.signedPosts?.status === "active"
        ) ?? null)
      : null;
  const thisDevice =
    pinned && ownPosts
      ? buildDevice(
          ownPosts.grant,
          pinned.encryptedDevice,
          new Set(input.ownSigningKeys.map((key) => key.toLowerCase())),
          input.now
        )
      : pinned;
  // Signed posts this browser holds through a grant linked to another
  // encrypted-DM device: shown on the card, revoked only from that row.
  const sharedPosts =
    thisDevice !== null && thisDevice.signedPosts?.status !== "active"
      ? (mine.find(
          (device) =>
            device !== pinned &&
            device !== ownPosts &&
            device.encryptedDevice !== null &&
            device.signedPosts?.status === "active"
        ) ?? null)
      : null;
  const card =
    thisDevice && sharedPosts?.signedPosts
      ? {
          ...thisDevice,
          sharedSignedPosts: {
            permission: sharedPosts.signedPosts,
            sharedWith: sharedPosts.label,
          },
        }
      : thisDevice;
  const rest = active.filter(
    (device) => device !== pinned && device !== ownPosts
  );
  // Never a key this browser holds: revoking it could delete its chats.
  const isEarlierSetup = (device: SecurityDevice) =>
    card !== null &&
    !device.isThisDevice &&
    device.label === card.label &&
    device.createdAt < card.createdAt &&
    (device.lastActiveAt === null || device.lastActiveAt <= card.createdAt);
  const ended = devices
    .filter((device) => !isDeviceActive(device))
    .toSorted((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const recent = ended.filter(
    (device) =>
      device.endedAt !== null &&
      input.now - device.endedAt <= DEVICE_HISTORY_WINDOW_MS
  );
  return {
    thisDevice: card,
    otherDevices: rest
      .filter((device) => !isEarlierSetup(device))
      .toSorted(byNewest),
    earlierSetups: rest.filter(isEarlierSetup).toSorted(byNewest),
    history: recent,
    olderHistoryCount: ended.length - recent.length,
  };
}
