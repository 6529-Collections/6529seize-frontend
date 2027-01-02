import type { HistorySummary } from "./history-order";
import type { ConversationPin, PinRankVersions } from "./conversation-pins";
import type {
  ApiE2eeDeviceGrant,
  ApiE2eeNotifyHint,
  ApiE2eePlatform,
} from "./api-types";
import type { ImportedPayload } from "./imported-payload";
import type { Payload, PayloadAttachment } from "./payload";
import type { E2eeNoticeType } from "./notice-types";
import type { E2eePoll } from "./types";
import type { GroupMetadata, WasmLeaf } from "./wasm-types";

/** Records the engine persists per profile (contract 8.7). */

export interface StoredDevice {
  profileId: string;
  deviceKey: string;
  wallet: string;
  grant: ApiE2eeDeviceGrant;
  grantId: string;
  walletSignature: string;
  /** False until POST /e2ee/devices succeeded (the signature is kept). */
  registered: boolean;
  /**
   * NC8: set when a combined sign-in grant also granted this device's MLS
   * key; registration then goes through POST /e2ee/devices/login-grant with
   * this grant id, and no wallet prompt. `walletSignature` is the SIWE one.
   */
  loginGrantId?: string;
  /** True once the MLS credential is set and the first KeyPackages uploaded. */
  provisioned: boolean;
  label: string;
  platform: ApiE2eePlatform;
  createdAt: number;
  /** When the current last-resort KeyPackage was uploaded (ms). */
  lastResortAt: number | null;
  /**
   * True once the last-resort KeyPackage on the server was made by a client
   * with self groups (P60 §2 rule 6). A device updated from an older client
   * replaces it at once: its siblings see the change and may then claim
   * through its older KeyPackages (engine/claims.ts).
   */
  lastResortSelfSync?: boolean;
  /**
   * True once the one-time KeyPackages on the server were made by a client
   * with self groups: a device updated from an older client replaces its
   * pool at once (`replace_one_time`), so the next claim of it returns a
   * KeyPackage a self group can add (P60 §2 rule 6).
   */
  poolSelfSync?: boolean;
  /** Which wallets this profile trusts for each person (engine/trust.ts). */
  trust?: StoredTrust;
  /**
   * The server listed this device as revoked but the revocation did not
   * verify here: the engine stays stopped (no sync, no sends) until the user
   * turns encrypted messages on again, which checks once more.
   */
  revocationUnverified?: boolean;
  /**
   * A device of an earlier MLS suite, retired with its history kept (D172):
   * kept only for its trust pins until the next device replaces it.
   */
  retired?: boolean;
  /** Read-state sync bookkeeping of this device (D175, P60). */
  readSync?: StoredReadSync;
  conversationPins?: StoredConversationPins;
  /** Absent on an older device. An explicit null is an invalid receipt. */
  firstPqRequest?: {
    readonly profileId: string;
    readonly deviceKey: string;
    readonly requestId: string;
  } | null;
}

export interface StoredConversationPins {
  readonly versions: Readonly<Record<string, ConversationPin>>;
  readonly unsent: readonly string[];
  readonly ranks?: PinRankVersions;
  readonly unsentRanks?: readonly string[];
}

/** What this device still owes its siblings in read-state sync (P60 §4). */
export interface StoredReadSync {
  /** Chats read here whose position has not been sent yet. */
  unsent: string[];
  /** When this device last created a self group (ms; once a day at most). */
  createdAt?: number;
  /**
   * Since when this device, with siblings but no self group, has waited to
   * be added to theirs (ms; P60 §2 rule 1).
   */
  waitingSince?: number;
  /**
   * Siblings this device claimed through to a last-resort KeyPackage that
   * lacked the self-group capability, each with that KeyPackage's expiry
   * (s): older clients, claimed no more until they replace it, as an
   * update does (P60 §2 rule 6).
   */
  claimedThrough?: Record<string, number>;
  /**
   * When this device claimed KeyPackages for self groups in the last hour
   * (ms): at most its share of the profile's self-group claim budget
   * (engine/self-group-claims.ts).
   */
  selfGroupClaims?: number[];
  /** No self-group claims until then (ms): the server refused a claim. */
  claimsPausedUntil?: number;
}

/**
 * Trust on first use for device owners. The server says which profile a
 * device belongs to; only the wallet signature on its grant is checked, so
 * each person's wallets are pinned when first seen and a device signed by any
 * other wallet waits for the user's explicit "Add device".
 */
export interface StoredTrust {
  /**
   * profile id -> lowercase wallets pinned for that person. The entry for
   * this profile itself only serves to judge revocations; which of its own
   * devices are added follows `ownWallets`.
   */
  wallets: Record<string, string[]>;
  /** Device keys the user added explicitly (new or unverified wallet). */
  approved: string[];
  /** Device keys whose new-wallet notice the user dismissed. */
  ignored: string[];
  /**
   * Lowercase wallets the user trusts for this profile's own devices: added
   * with "Add device", or a wallet this device was signed by before. Never
   * filled on first sighting; this device's current wallet always counts.
   * Absent only on records written before this list existed.
   */
  ownWallets?: string[];
  /**
   * The wallets pinned for this profile before `ownWallets` existed. They
   * never add a device; they only count as revokers of this device itself
   * (with a verifying signature and grant).
   */
  legacyOwnWallets?: string[];
  /**
   * Post-quantum device approval (D258(b), contract section 5): the
   * enrolment pinned for each person (this profile included). Once pinned,
   * that person's devices are trusted only when approved under it. Absent
   * on records written before device approval.
   */
  pqPins?: Record<string, StoredPqPin>;
  /**
   * Per person, the server enrolment id whose key change the chat notices
   * took (engine/pq-pins.ts), so a delivered change is not reported again
   * after a reload. Only delivered changes are written.
   */
  pqSeen?: Record<string, string>;
  /**
   * This device has seen the server's post-quantum fields on GET /e2ee/me
   * (contract v1.3 section 11.2). Kept when they go away: a server that
   * stops answering them makes pinned people's devices untrusted, not
   * trusted by wallet again.
   */
  pqServerSeen?: boolean;
  /** Earliest cutoff seen on this device via /me, including older stores. */
  pqLastCutoffAt?: number | null;
  /** Earliest additional cutoff observed for each person's own record. */
  pqProfileCutoffs?: Record<string, number>;
  /**
   * Per person, the enrolment id of a key change the user ignored: its
   * banners stay hidden until the person's key changes again.
   */
  pqIgnored?: Record<string, string>;
}

/** A pinned post-quantum enrolment: its id and root key hash (lowercase). */
export interface StoredPqPin {
  /** Preserve the warning if the browser closes before writing the notice. */
  replaced?: boolean;
  enrolmentId: string;
  rootKeyHash: string;
}

export interface StoredMember {
  deviceKey: string;
  profileId: string | null;
  leaf: number;
  identity: string;
}

export interface LeafActivity {
  /** Last commit by or adding the leaf (ms). */
  at: number;
  /** False when only the join time is known (history before joining). */
  known: boolean;
}

export interface PendingCommitRecord {
  /** A member removal requested by the admin on this device. */
  removeMember?: boolean;
  epoch: number;
  entryHash: string;
  added: WasmLeaf[];
  removed: WasmLeaf[];
  metadataAfter: GroupMetadata | null;
  selfUpdate: boolean;
  newEpochFp: string;
  createdAt: number;
}

/**
 * "restored": known only from a history backup, read-only until joined.
 * "superseded": made under an earlier MLS ciphersuite; history kept, MLS
 * state dropped, read-only (D172).
 */
export type StoredGroupStatus =
  | "active"
  | "invalid"
  | "left"
  | "removed"
  | "restored"
  | "superseded";

export interface StoredGroup {
  g: string;
  status: StoredGroupStatus;
  metadata: GroupMetadata;
  /** Last processed log seq. */
  cursor: number;
  epoch: number;
  epochFp: string;
  /** Recent epoch -> epoch_fp (split-view detection, 8.1.3). */
  epochFps: Record<string, string>;
  /** MLS membership snapshots for application messages that arrive after an own commit. */
  previousPollRosters?: Record<string, string[]>;
  commitKey: string;
  members: StoredMember[];
  splitView: boolean;
  invalidReason: string | null;
  delayed: boolean;
  /** Device keys whose principal proposed leaving (STRICT removals). */
  leaving: string[];
  /** Device keys whose grant failed verification when seen (STRICT). */
  badGrants: string[];
  activity: Record<string, LeafActivity>;
  lastSelfUpdateAt: number;
  selfUpdateRequested: boolean;
  rosterCheckNeeded: boolean;
  /** Seqs of our own messages (we cannot decrypt our own ciphertext). */
  sentSeqs: number[];
  /** Other attempts for own poll events already applied from the log. */
  sentPollAttempts?: string[];
  readSeq: number;
  /** Incremental summary of processed, persisted local history. */
  history?: HistorySummary;
  /** Last intentional inbox activity. Zero means no known date on this device. */
  lastActivityAt?: number;
  /** Best known date while an earlier local history scan is incomplete. */
  pendingActivityAt?: number;
  /** Check this Welcome against the next roster if the first lookup failed. */
  pendingInvitation?: {
    epoch: number;
    at: number;
    deviceKeys?: string[];
    unresolvedKeys?: string[];
  };
  createdAt: number;
  joinedAt: number;
  updatedAt: number;
  pendingCommit: PendingCommitRecord | null;
  /** The MLS ciphersuite (absent: groups made before D172, 0x004F). */
  ciphersuite?: number;
  /** The conversation that continues this superseded one (this device). */
  successor?: string | null;
  /**
   * True while that successor is still being set up (members not added
   * yet): it is stored with the new group, but not reused or shown until
   * the creation finished.
   */
  successorPending?: boolean;
  /** The superseded conversation this one continues (this device). */
  predecessor?: string | null;
  /**
   * Self groups only (D175, P60): read positions received from this
   * profile's other devices, kept until they apply. Chat handle -> seq.
   */
  readSync?: { received: Record<string, number> };
  /** Pin updates from the self group, saved atomically with its log cursor. */
  receivedPins?: Readonly<Record<string, ConversationPin>>;
  receivedPinRanks?: PinRankVersions;
}

export interface StoredNotice {
  type: E2eeNoticeType;
  actorProfileId: string | null;
  targetProfileIds: string[];
  detail?: string;
  /**
   * device_added: when it was added, this device had not verified the new
   * device for its owner (its wallet was not trusted for them here, or its
   * signature could not be checked here).
   */
  unverified?: boolean;
  /**
   * device_added and device_removed (D258): each device the commit added
   * or removed for the notice's owner, in commit order.
   */
  devices?: StoredNoticeDevice[];
}

/**
 * A device named by a device notice, as the server's device directory
 * described it when the commit was applied. The server stores the name
 * and platform unsigned beside the device's grant, so they describe the
 * device without proving anything about it. Empty strings: the directory
 * had no record of the device.
 */
export interface StoredNoticeDevice {
  /** The device's coarse name, such as "Chrome on Windows". */
  label: string;
  /** "web", "desktop" or "phone". */
  platform: string;
}

/** One signed payload exactly as received, enough for a verifiable report. */
export interface SignedVersion {
  epoch: number;
  body: string;
  sig: string;
  senderDeviceKey: string;
}

export interface StoredMessage {
  poll?: E2eePoll;
  /** The last vote event from each device of an enrolled profile. */
  pollVoteIds?: Record<string, string>;
  /** Superseded vote IDs, retained per device to reject delayed retries. */
  pollVoteHistory?: Record<string, string[]>;
  id: string;
  g: string;
  seq: number;
  kind: "message" | "notice";
  senderProfileId: string | null;
  senderDeviceKey: string | null;
  ts: number;
  serverTs: number;
  text: string;
  mentions: string[];
  reply: string | null;
  /** Includes the per-file key material; never leaves the engine. */
  attachments: PayloadAttachment[];
  editedAt: number | null;
  deleted: boolean;
  reactions: Record<string, string[]>;
  sigOk: boolean;
  undecryptable: boolean;
  pending: boolean;
  notice?: StoredNotice;
  /** Epoch and exact body bytes (base64) + sig64 for verifiable reports. */
  epoch: number | null;
  body: string | null;
  sig: string | null;
  /**
   * The latest applied edit's own signed `edit` payload, the version the
   * reader sees. Null when that edit has no signed copy (this device's own
   * edit). Absent on messages never edited, and on ones edited before this
   * field existed.
   */
  latestEdit?: SignedVersion | null;
  /** Set when the message was moved from an unencrypted DM (D146). */
  imported?: ImportedPayload;
  /**
   * Set on an own message that was never sent and no longer will be from
   * here (D172: its conversation was superseded while it was still queued).
   * Local only; `pending` is false. The text stays until the user resends
   * it in the conversation that continues this one, or deletes it.
   */
  unsent?: { reason: StoredUnsentReason; at: number };
}

/** Why an own message stayed unsent (see StoredMessage.unsent). */
export type StoredUnsentReason = "suite_upgrade";

export interface SealedOutboxMessage {
  epoch: number;
  data: string;
  epochFp: string;
}

export interface StoredOutboxItem {
  /** Whether an optimistic edit, deletion or reaction changed the target. */
  changedTarget?: boolean;
  id: string;
  g: string;
  payload: Payload;
  notify: ApiE2eeNotifyHint[];
  createdAt: number;
  /** The ciphertext last submitted (lets a crashed send be recognized). */
  sealed: SealedOutboxMessage | null;
  /** A confirmed poll event still awaiting ordered application from the log. */
  acceptedSeq?: number;
  /** Ciphertext fingerprints of submitted poll events, keyed to their MLS epoch. */
  pollAttempts?: Record<string, number>;
  /** Captured membership for each epoch used to submit an own poll creation. */
  pollAttemptRosters?: Record<string, string[]>;
}
