import { parseCredentialIdentity } from "../grant";
import type { PqKeyChange } from "../pq/key-change";
import type {
  StoredMessage,
  StoredNotice,
  StoredNoticeDevice,
} from "../records";
import type { GroupMetadata } from "../wasm-types";
import { checkpoint, type EngineContext } from "./context";
import type { MemberRef } from "./required-changes";
import type { GroupRuntime } from "./store";

/**
 * Contract 8.6 timeline notices: those derived from a merged commit (pure),
 * and the local lines for post-quantum key changes.
 */

export interface CommitChange {
  committerProfileId: string | null;
  membersBefore: readonly MemberRef[];
  added: readonly MemberRef[];
  removed: readonly MemberRef[];
  metadataBefore: GroupMetadata;
  metadataAfter: GroupMetadata;
  /** Device keys removed because their principal proposed leaving. */
  leaving: ReadonlySet<string>;
  /** The epoch-0 creation commit by the creator. */
  creation: boolean;
  /** device key -> lowercase wallet in the added leaf's credential. */
  addedWallets?: ReadonlyMap<string, string>;
  /**
   * Added device keys this device has not verified for their owner (wallet
   * not trusted for them here, or signature not checked here).
   */
  unverifiedAdds?: ReadonlySet<string>;
  /**
   * Device key -> the name and platform the server's device directory gives
   * the device, for device notices (D258). When set, every device notice
   * names each of its devices; a key without an entry is named as unknown.
   */
  deviceInfo?: ReadonlyMap<string, StoredNoticeDevice>;
}

/** Wallets that signed the added leaves' grants, for the notice. */
export function credentialWallets(
  leaves: readonly { device_key: string; identity: string }[]
): Map<string, string> {
  const out = new Map<string, string>();
  for (const leaf of leaves) {
    const credential = parseCredentialIdentity(leaf.identity);
    if (credential) {
      out.set(leaf.device_key.toLowerCase(), credential.wallet);
    }
  }
  return out;
}

const principalsOf = (members: readonly MemberRef[]): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const member of members) {
    if (member.profileId !== null) {
      counts.set(member.profileId, (counts.get(member.profileId) ?? 0) + 1);
    }
  }
  return counts;
};

type RosterChange = Pick<
  CommitChange,
  "membersBefore" | "added" | "removed" | "creation"
>;

function membersAfter(change: RosterChange): MemberRef[] {
  const removedKeys = new Set(change.removed.map((member) => member.deviceKey));
  return [
    ...change.membersBefore.filter(
      (member) => !removedKeys.has(member.deviceKey)
    ),
    ...change.added,
  ];
}

function departureNotices(
  change: CommitChange,
  gone: string[]
): StoredNotice[] {
  const left: string[] = [];
  const removed: string[] = [];
  for (const profileId of gone) {
    const leaves = change.removed.filter(
      (member) => member.profileId === profileId
    );
    const voluntary =
      profileId === change.committerProfileId ||
      leaves.every((member) => change.leaving.has(member.deviceKey));
    (voluntary ? left : removed).push(profileId);
  }
  const notices: StoredNotice[] = [];
  for (const profileId of left) {
    notices.push({
      type: "left",
      actorProfileId: profileId,
      targetProfileIds: [profileId],
    });
  }
  if (removed.length > 0) {
    notices.push({
      type: "removed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: removed,
    });
  }
  return notices;
}

/** Each device as the notice stores it; unknown devices get empty strings. */
function describeDevices(
  change: CommitChange,
  members: readonly MemberRef[]
): { devices?: StoredNoticeDevice[] } {
  const info = change.deviceInfo;
  if (!info) {
    return {};
  }
  return {
    devices: members.map((member) => {
      const device = info.get(member.deviceKey);
      return {
        label: device?.label ?? "",
        platform: device?.platform ?? "",
      };
    }),
  };
}

/** Devices of the chosen owners, grouped by owner in commit order. */
function byOwner(
  members: readonly MemberRef[],
  owners: ReadonlyMap<string, number>
): Map<string, MemberRef[]> {
  const out = new Map<string, MemberRef[]>();
  for (const member of members) {
    if (member.profileId === null || !owners.has(member.profileId)) {
      continue;
    }
    const devices = out.get(member.profileId) ?? [];
    devices.push(member);
    out.set(member.profileId, devices);
  }
  return out;
}

/** The wallets that signed a group's devices, comma separated. */
function signingWallets(
  change: CommitChange,
  group: readonly MemberRef[]
): { detail?: string } {
  const wallets = new Set<string>();
  for (const member of group) {
    const wallet = change.addedWallets?.get(member.deviceKey);
    if (wallet) {
      wallets.add(wallet);
    }
  }
  return wallets.size > 0 ? { detail: [...wallets].join(",") } : {};
}

/**
 * "device_added" notices for new devices of existing members, one per
 * owner, naming each device (D258). Devices not verified for their owner
 * here get their own notice, marked `unverified`, so its copy can say so.
 */
function addedDeviceNotices(
  change: CommitChange,
  before: Map<string, number>
): StoredNotice[] {
  const isUnverified = (member: MemberRef) =>
    change.unverifiedAdds?.has(member.deviceKey) === true;
  const notices: StoredNotice[] = [];
  for (const [owner, members] of byOwner(change.added, before)) {
    const groups: [MemberRef[], boolean][] = [
      [members.filter((member) => !isUnverified(member)), false],
      [members.filter(isUnverified), true],
    ];
    for (const [group, unverified] of groups) {
      if (group.length > 0) {
        notices.push({
          type: "device_added",
          actorProfileId: change.committerProfileId,
          targetProfileIds: [owner],
          ...signingWallets(change, group),
          ...(unverified ? { unverified: true } : {}),
          ...describeDevices(change, group),
        });
      }
    }
  }
  return notices;
}

/** "device_removed" notices, one per owner who stays in the chat. */
function removedDeviceNotices(
  change: CommitChange,
  after: Map<string, number>
): StoredNotice[] {
  return [...byOwner(change.removed, after)].map(
    ([owner, members]): StoredNotice => ({
      type: "device_removed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: [owner],
      ...describeDevices(change, members),
    })
  );
}

function deviceNotices(
  change: CommitChange,
  before: Map<string, number>,
  after: Map<string, number>
): StoredNotice[] {
  // The creation commit adds the creator's other devices with the chat:
  // they belong to the first roster and are not new devices.
  if (change.creation) {
    return [];
  }
  return [
    ...addedDeviceNotices(change, before),
    ...removedDeviceNotices(change, after),
  ];
}

function metadataNotices(change: CommitChange): StoredNotice[] {
  const notices: StoredNotice[] = [];
  const before = change.metadataBefore;
  const after = change.metadataAfter;
  if (before.name !== after.name) {
    notices.push({
      type: "renamed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: [],
      detail: after.name ?? "",
    });
  }
  const promoted = after.admins.filter((id) => !before.admins.includes(id));
  const demoted = before.admins.filter((id) => !after.admins.includes(id));
  if (promoted.length > 0) {
    notices.push({
      type: "admins_changed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: promoted,
      detail: "added",
    });
  }
  if (demoted.length > 0) {
    notices.push({
      type: "admins_changed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: demoted,
      detail: "removed",
    });
  }
  return notices;
}

/**
 * The device keys that the commit's device notices will name: added devices
 * of members already in the chat and removed devices of members who stay.
 * None on the creation commit. Only these need a directory lookup.
 */
export function noticeDeviceKeys(change: RosterChange): string[] {
  if (change.creation) {
    return [];
  }
  const before = principalsOf(change.membersBefore);
  const after = principalsOf(membersAfter(change));
  const keys = new Set<string>();
  for (const members of [
    ...byOwner(change.added, before).values(),
    ...byOwner(change.removed, after).values(),
  ]) {
    for (const member of members) {
      keys.add(member.deviceKey);
    }
  }
  return [...keys];
}

export function deriveCommitNotices(change: CommitChange): StoredNotice[] {
  const before = principalsOf(change.membersBefore);
  const after = principalsOf(membersAfter(change));
  const joined = [...after.keys()].filter((id) => !before.has(id));
  const gone = [...before.keys()].filter((id) => !after.has(id));
  const notices: StoredNotice[] = [];
  if (change.creation) {
    notices.push({
      type: "created",
      actorProfileId: change.committerProfileId,
      targetProfileIds: joined.filter((id) => id !== change.committerProfileId),
    });
  } else if (joined.length > 0) {
    notices.push({
      type: "joined",
      actorProfileId: change.committerProfileId,
      targetProfileIds: joined,
    });
  }
  notices.push(
    ...departureNotices(change, gone),
    ...deviceNotices(change, before, after),
    ...metadataNotices(change)
  );
  if (notices.length === 0) {
    notices.push({
      type: "safety_code_changed",
      actorProfileId: change.committerProfileId,
      targetProfileIds: [],
    });
  }
  return notices;
}

export function noticeMessage(input: {
  g: string;
  seq: number;
  index: number;
  serverTs: number;
  notice: StoredNotice;
}): StoredMessage {
  return {
    id: `notice-${input.seq}-${input.index}`,
    g: input.g,
    seq: input.seq,
    kind: "notice",
    senderProfileId: input.notice.actorProfileId,
    senderDeviceKey: null,
    ts: input.serverTs,
    serverTs: input.serverTs,
    text: "",
    mentions: [],
    reply: null,
    attachments: [],
    editedAt: null,
    deleted: false,
    reactions: {},
    sigOk: true,
    undecryptable: false,
    pending: false,
    notice: input.notice,
    epoch: null,
    body: null,
    sig: null,
  };
}

/**
 * Consecutive key-only commits collapse into one "safety code changed"
 * notice: returns the id of the notice to replace, if any.
 */
export function collapsibleSafetyNotice(
  ordered: readonly StoredMessage[]
): string | null {
  const last = ordered.at(-1);
  if (last?.kind === "notice" && last.notice?.type === "safety_code_changed") {
    return last.id;
  }
  return null;
}

/**
 * The log can stand still between two enrolments. At equal sequence
 * numbers, history sorts notices by id. Use the creation time of the
 * stored enrolment so a replacement follows the key it superseded.
 */
const keyChangeNoticeId = (change: PqKeyChange): string =>
  `pq-keys-${String(change.at).padStart(16, "0")}-${change.profileId}-${change.enrolmentId.toLowerCase()}`;

/** Active chats (not the self group) that have the person as a member. */
function groupsWithMember(
  ctx: EngineContext,
  profileId: string
): GroupRuntime[] {
  return [...ctx.store.groups.values()].filter(
    (runtime) =>
      runtime.record.status === "active" &&
      runtime.record.metadata.kind !== "self" &&
      runtime.record.members.some((member) => member.profileId === profileId)
  );
}

/**
 * "security_keys_changed" lines (D258): one local line in each active chat
 * that has the person as a member. No commit carries post-quantum keys, so
 * each device writes the line when it learns of the change. The line takes
 * the chat's latest log seq, so it follows what is already there without
 * moving read positions, and shows the enrolment's own time. Call it from
 * the engine's serialized work, as other engine writes are.
 */
export async function recordPqKeyChangeNotices(
  ctx: EngineContext,
  change: PqKeyChange
): Promise<void> {
  const id = keyChangeNoticeId(change);
  const written: GroupRuntime[] = [];
  for (const runtime of groupsWithMember(ctx, change.profileId)) {
    const record = runtime.record;
    if (
      runtime.messages.has(id) ||
      (await ctx.storage.getMessage(ctx.profileId, record.g, id)) !== null
    ) {
      continue;
    }
    written.push(runtime);
  }
  if (ctx.disposed || written.length === 0) {
    return;
  }
  for (const runtime of written) {
    const record = runtime.record;
    const message: StoredMessage = {
      ...noticeMessage({
        g: record.g,
        seq: Math.max(record.cursor, record.history?.maxSeq ?? 0),
        index: 0,
        serverTs: change.at,
        notice: {
          type: "security_keys_changed",
          actorProfileId: change.profileId,
          targetProfileIds: [change.profileId],
          detail: change.kind,
        },
      }),
      id,
    };
    runtime.messages.set(id, message);
    runtime.dirty.add(id);
  }
  try {
    await checkpoint(ctx, { groups: written, skipWasm: true });
  } catch (error) {
    for (const runtime of written) {
      runtime.messages.delete(id);
      runtime.dirty.delete(id);
    }
    throw error;
  }
  for (const runtime of written) {
    ctx.store.touch(runtime.record.g);
  }
}
