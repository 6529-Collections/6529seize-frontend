import type { ApiE2eePqFirstAction, ApiE2eePqFirstState } from "./api-types";
import type { LookupReads } from "./lookup-reads";
import type { HistoryPageOptions } from "./history-order";
import type { E2eeApiClient } from "./api";
import type { BackupHistory } from "./backup/format";
import type { BackupStateStore } from "./backup/state";
import type { E2eeNoticeType } from "./notice-types";
import type { PollDefinition } from "./payload";
import type { PqApprovalKeyStore } from "./pq/approval-key-store";
import type { PqSigner } from "./pq/signer";
import type { E2eeStorage } from "./storage";
import type { WasmModule } from "./wasm-types";

/** Contract section 12: the engine <-> UI interface. */

export type { E2eeNoticeType } from "./notice-types";
export type { E2eeApiClient } from "./api";
export type { E2eeStorage } from "./storage";
export type { WasmModule } from "./wasm-types";

export type E2eeEngineStatus =
  | "unsupported" // no WebAssembly / IndexedDB / WebCrypto
  | "loading"
  | "needs-enrollment" // no device for this profile on this browser
  | "enrolling" // waiting for the wallet signature / registration
  | "ready"
  | "device-limit" // 10 active devices: user must revoke one
  | "error";

/** How far the first chat discovery has got on this device. */
export type E2eeInitialSyncStatus =
  | "pending"
  | "waiting"
  | "delayed"
  | "awaiting-invitation"
  | "failed"
  | "complete";

export const E2EE_INITIAL_INBOX_WAIT_MS = 15_000;

export interface E2eeDeviceInfo {
  linkedAuthorProof?: boolean;
  authorProofGrantId?: string;
  deviceKey: string;
  label: string;
  platform: "web" | "desktop" | "phone";
  createdAt: number;
  lastSeenAt: number | null;
  expiresAt: number; // ms
  revokedAt: number | null;
  isThisDevice: boolean;
  verified: boolean;
  /** Lowercase wallet that signed the device's grant. */
  wallet?: string;
  /**
   * Another active device of this profile that this device does not add to
   * chats until the user adds it ("Add device", `trustDevice`): its wallet
   * is not this device's and was not added here, or its signature could not
   * be checked here. Once the profile has turned on post-quantum protection
   * (D258(b)): a device not approved under it, which is approved with its
   * code (`approveOwnDevice`), never with "Add device".
   */
  needsApproval?: boolean;
  /**
   * False when this device may not revoke it: the profile has turned on
   * post-quantum protection, this device is not approved under it and the
   * listed device is (contract v1.2 section 10.4). Absent otherwise.
   */
  canRevoke?: boolean;
}

export interface E2eeMember {
  profileId: string;
  handle: string | null;
  pfp: string | null;
  wallets: string[];
  isAdmin: boolean;
  /**
   * `wallet`: the lowercase wallet that signed the device's grant.
   * `walletPinned`: this device trusts that wallet for the member (pinned
   * for them, added with "Add device", or, for the viewer, this device's own
   * wallet); false means the device is not yet verified for the member here.
   */
  devices: {
    deviceKey: string;
    label: string;
    verified: boolean;
    wallet: string | null;
    walletPinned?: boolean;
  }[];
}

/**
 * A device of a chat member that is not added automatically: its grant is
 * signed by a wallet not yet trusted for that person ("new-wallet"), or by a
 * contract wallet whose signature this device could not check ("unverified").
 * Post-quantum device approval (D258(b)) adds three reasons that "Add
 * device" never overrides:
 * - "pq-unapproved": the person turned on post-quantum protection and none
 *   of their devices, nor their recovery code, has approved this one yet;
 *   their own devices approve it (`approveOwnDevice`).
 * - "pq-new-key": the person's post-quantum key is new to this device (an
 *   enrolment after the cutoff, a reset, or one that replaced the key this
 *   device knew); `acceptPqKey`, naming the enrolment the user saw, accepts
 *   it, and `ignorePqKey` hides that key change.
 * - "pq-not-enrolled": past the cutoff, the person has not turned on
 *   post-quantum protection; only enrolling lets their devices in.
 */
export interface E2eeUntrustedDevice {
  profileId: string;
  deviceKey: string;
  wallet: string; // lowercase
  reason:
    | "new-wallet"
    | "unverified"
    | "pq-unapproved"
    | "pq-new-key"
    | "pq-not-enrolled";
}

/** Progress of signing approvals for several devices. */
export interface E2eePqProgress {
  done: number;
  total: number;
}

/** Another device of this profile that waits for approval (D258(b)). */
export interface E2eePqPendingDevice {
  deviceKey: string;
  label: string;
  platform: "web" | "desktop" | "phone";
  createdAt: number;
}

/** A person's post-quantum key that waits for the user's accept (D258(b)). */
export interface E2eePqKeyChange {
  profileId: string;
  /**
   * "late": they turned protection on after the cutoff, first seen here.
   * "replaced": it differs from the key this device knew, or it set up
   * protection again (a reset).
   * "wallet": first seen here, signed by a wallet this device doesn't trust
   * for them (not one of their pinned wallets; for this profile, not an
   * own wallet).
   */
  reason: "late" | "replaced" | "wallet";
  /** The enrolment to accept (`acceptPqKey`), lowercase. */
  enrolmentId: string;
}

/** A request never establishes a root or authorizes devices. */
export interface E2eePqEnrolResult {
  pending: true;
  requestId: string;
}

export interface E2eePqFirstDecision {
  requestId: string;
  action: ApiE2eePqFirstAction["action"];
  actor: string;
}

/**
 * Post-quantum device approval for this profile (D258(b)), as a snapshot.
 * `available` is false on a server without device approval; the rest then
 * says nothing and no flow runs.
 */
export interface E2eePqState {
  available: boolean;
  /** The server accepts new opt-ins. Independent of existing protection. */
  enrolmentEnabled: boolean;
  /** A previously available opt-in closed on a failed read or server refusal. */
  enrolmentUnavailable?: boolean;
  firstEnrolment?: ApiE2eePqFirstState | null;
  firstDeviceKey?: string;
  firstLocalRequestId?: string | null;
  firstWallet?: string;
  /** The profile has turned on post-quantum protection. */
  enrolled: boolean;
  /** Its current enrolment id, or null. */
  enrolmentId: string | null;
  /** When wallet-only devices stop being trusted (ms), or null. */
  cutoffAt: number | null;
  /**
   * This profile's record has been read and checked on this device. Until
   * then `thisDevice.approved`, `thisDevice.canApprove` and
   * `pendingOwnDevices` say nothing (an approved device reads as waiting).
   */
  checked: boolean;
  thisDevice: {
    /** Approved under the profile's enrolment. */
    approved: boolean;
    /** Holds an approval key that may approve other devices now. */
    canApprove: boolean;
    /** The code this device shows to be approved (XXXX-XXXX-XXXX), once announced. */
    approvalCode: string | null;
    /**
     * Approved, but its approval names no approval key of its own, so
     * it can't approve devices yet:
     * another device of the profile approves `approvalCode` to finish it.
     */
    needsKeyBinding: boolean;
    /** The listed approval key differs from this device's local key. */
    keyConflict: boolean;
    /**
     * This device's own wallet (lowercase) while another wallet is
     * connected, else null. Turning protection on (`enrolPq`) signs with
     * this device's own wallet only (E2EE_PQ_OTHER_WALLET).
     */
    walletToConnect: string | null;
  };
  /** Other active devices of the profile not approved under its enrolment. */
  pendingOwnDevices: E2eePqPendingDevice[];
  /**
   * Other approved devices of the profile that announced an approval key
   * their approval doesn't name yet: their code finishes setting them up.
   */
  unboundOwnDevices: E2eePqPendingDevice[];
  /** Approvals still being signed after an enrolment, or null. */
  reauthorization: E2eePqProgress | null;
  /**
   * Approvals this device should sign in the background (renewals, or the
   * rest of an enrolment), or its approval key under the profile's
   * enrolment, wait for the user: the signing worker can't run here, and
   * that work in the page waits for `finishPqSigning`.
   */
  signingWaits: boolean;
  /**
   * People (this profile included) whose post-quantum key waits for the
   * user's accept (`acceptPqKey`). A key change the user ignored
   * (`ignorePqKey`) is left out, except this profile's own.
   */
  needsAccept: E2eePqKeyChange[];
  /** This profile's own entry of `needsAccept`, or null. */
  ownKeyChange: E2eePqKeyChange | null;
}

export interface E2eeAttachment {
  blob: string;
  mime: string;
  size: number;
  name: string;
  width?: number;
  height?: number; // key material stays inside the engine
}

/** Why an own message stayed unsent (E2eeMessage.unsent). */
export type E2eeUnsentReason = "suite_upgrade";

export interface E2eePoll extends PollDefinition {
  eligibleDeviceKeys: string[];
  ballots: Record<string, { seq: number; options: number[] }>;
  closed: boolean;
}

/**
 * A device named by a device notice: its name and platform as the server's
 * device directory gave them, unsigned. Empty strings when unknown.
 */
export interface E2eeNoticeDevice {
  label: string;
  platform: string;
}

export interface E2eeMessage {
  id: string;
  g: string;
  seq: number;
  kind: "message" | "notice";
  senderProfileId: string | null;
  senderDeviceKey: string | null;
  ts: number; // sender clock
  serverTs: number; // server receive time
  text: string;
  mentions: string[];
  reply: string | null;
  attachments: E2eeAttachment[];
  editedAt: number | null;
  deleted: boolean;
  reactions: Record<string, string[]>; // reaction -> profileIds
  sigOk: boolean;
  undecryptable: boolean;
  pending: boolean; // in the outbox, not yet sequenced
  /**
   * An own message that was never sent and no longer sends (`pending` is
   * false). "suite_upgrade": its conversation was superseded (D172) while
   * the message was still queued. Its text is kept on this device only; the
   * user may resend it in the conversation that continues this one
   * (`resendUnsent`) or delete it (`discardUnsent`). Absent otherwise.
   */
  unsent?: E2eeUnsentReason;
  notice?: {
    type: E2eeNoticeType;
    actorProfileId: string | null;
    targetProfileIds: string[];
    detail?: string;
    /** device_added: not yet verified for its owner on this device. */
    unverified?: boolean;
    /**
     * device_added and device_removed: each device added or removed, with
     * the name and platform the server's device directory gave it (D258).
     */
    devices?: E2eeNoticeDevice[];
  };
  /** Moved from an unencrypted 6529.io DM: not verified (D146). */
  imported?: E2eeImported;
  poll?: E2eePoll;
}

/**
 * Where an imported message came from. Its author and times are what
 * 6529's server copy said; the importer's device signed the message, so
 * nothing proves the original author wrote it.
 */
export interface E2eeImported {
  waveId: string;
  dropId: string;
  part: number;
  serialNo: number;
  authorProfileId: string;
  authorHandle: string | null;
  createdAt: number; // ms, original server time
  editedAt: number | null;
  replyToDropId: string | null;
  /** Images and files of the original that were not carried over. */
  mediaNotImported: number;
  reactions: [string, number][];
}

/** One signed payload a report would send, as its reader would see it. */
export interface E2eeReportVersion {
  text: string;
  attachmentNames: string[];
}

export interface E2eeReportPreview {
  /** The version shown now (the latest edit); null when it can't be sent. */
  latest: E2eeReportVersion | null;
  /** The original of an edited message; null when not edited or unavailable. */
  original: E2eeReportVersion | null;
}

/** What keeps a delayed conversation waiting (8.3). */
export type E2eeDelayedReason = "send" | "commit";

export interface E2eeConversation {
  /** Original DM peer, retained for titles after leaving; not a current member. */
  dmPeer?: E2eeMember | null;
  /** The viewing profile pinned this thread in its inbox. */
  pinned?: boolean;
  /** Position in the viewing profile's pinned chat order. */
  pinPosition?: number;
  g: string;
  kind: "dm" | "group";
  name: string | null;
  members: E2eeMember[];
  admins: string[];
  createdBy: string;
  epoch: number;
  safetyCode: string; // "abcd efgh ijkl mnop"
  /**
   * "restored": from a history backup, read-only until this device joins.
   * "superseded": made under an earlier MLS ciphersuite (D172). Its history
   * stays readable on this device; it is read-only (sends, edits, reactions
   * and membership changes throw E2EE_SUPERSEDED) and continues through
   * `restart(g)`.
   */
  status: "active" | "invalid" | "left" | "removed" | "restored" | "superseded";
  /** The group's MLS ciphersuite (79 = 0x004F, 78 = 0x004E); informational. */
  ciphersuite?: number;
  /** The conversation that continues this one, when this device knows it. */
  successor?: string | null;
  /** The conversation this one continues (the reverse of `successor`). */
  predecessor?: string | null;
  delayed: boolean; // 8.3 stall banner
  /**
   * What keeps a delayed conversation waiting (8.3), null when not delayed:
   * "commit" while a required group change cannot go through, "send" while
   * only sending keeps failing. A stuck commit wins when both apply.
   */
  delayedReason: E2eeDelayedReason | null;
  splitView: boolean; // 8.6 alarm
  /** Members' devices waiting for "Add device" or "Ignore". */
  untrustedDevices: E2eeUntrustedDevice[];
  lastMessage: E2eeMessage | null;
  /** Notification cursor; excludes pending sends, own messages and imported history. */
  lastIncomingSeq?: number;
  unread: number;
  mentions: number;
  /** A local saved-history read failed; retry without changing MLS state. */
  historyError?: boolean;
  /** Latest chat activity, or zero when this device has no known date. */
  updatedAt: number;
}

/** The shared DM admission code behind POLICY or BLOCKED (legacy DM codes). */
export type E2eeEligibilityReason =
  | "DM_RECIPIENT_NOT_ACCEPTING"
  | "DM_RECIPIENT_PEOPLE_I_FOLLOW_ONLY"
  | "DM_RECIPIENT_GROUP_MEMBERS_ONLY"
  | "DM_SENDER_BLOCKED_RECIPIENT";

export interface E2eeEligibility {
  profileId: string;
  /** BLOCKED is only the viewer's own block; a recipient's block is POLICY. */
  status: "OK" | "POLICY" | "BLOCKED" | "NO_DEVICES";
  reason?: E2eeEligibilityReason | null;
}

/**
 * Debug view of read-state sync (D175, P60), shown in Devices on staging
 * builds only. Times are this device's clock (ms).
 */
export interface E2eeReadSyncStatus {
  /** The canonical self group's handle; null while this device has none. */
  readonly group: string | null;
  /** This profile's other devices in that group with this device. */
  readonly sharedWith: number;
  /** Older self groups this device is still in (it leaves once handed over). */
  readonly olderGroups: number;
  readonly reasons: readonly E2eeReadSyncReason[];
}

export type E2eeReadSyncReason =
  /** This device's self-group claims are used up; null: when is unknown. */
  | { readonly kind: "claim-budget"; readonly nextAt: number | null }
  /** A sibling claimed through to a last-resort KeyPackage of an older client. */
  | {
      readonly kind: "older-key-packages";
      readonly deviceKey: string;
      readonly device: string;
    }
  /** This device added the sibling; nothing heard from it in the group yet. */
  | {
      readonly kind: "invited";
      readonly deviceKey: string;
      readonly device: string;
      readonly since: number;
    }
  /** Missing siblings are looked at again at the first sync pass after this. */
  | { readonly kind: "maintenance"; readonly nextAt: number };

export interface E2eeEngine {
  // state (synchronous snapshots) + change subscription
  getStatus(): E2eeEngineStatus;
  getError(): string | null;
  getInitialSyncStatus(): E2eeInitialSyncStatus;
  /** Locally held device key, available before the server device list loads. */
  getLocalDeviceKey(): string | null;
  getThisDevice(): E2eeDeviceInfo | null;
  getDevices(): E2eeDeviceInfo[];
  /** Whether the server accepts encrypted attachments (false until known). */
  getAttachmentsEnabled(): boolean;
  getConversations(): E2eeConversation[]; // sorted by updatedAt desc
  getConversation(g: string): E2eeConversation | null;
  getMessages(g: string): E2eeMessage[]; // ascending seq, notices interleaved
  subscribe(listener: () => void): () => void; // any state change
  /** Debug only (staging builds show it); null before the device is set up. */
  getReadSyncStatus?(): E2eeReadSyncStatus | null;

  // lifecycle
  enroll(onProvisioning?: () => void): Promise<void>; // the single wallet prompt
  /**
   * Whether turning on needs a brand-new device key: no stored device that
   * enroll() would resume, register or renew. A combined sign-in (NC8) can
   * grant that key instead of the grant prompt.
   */
  needsNewDevice(): Promise<boolean>;
  /**
   * NC8: registers the key a combined sign-in just stored for this profile,
   * with no wallet prompt, and starts the engine. Resolves with the status
   * it settles on; a refused sign-in grant leaves "needs-enrollment".
   * `resumeStored` also accepts an existing encryption grant without renewing it.
   */
  enrollWithLoginGrant(options?: {
    /** Reuse an existing encryption grant after a signing-only sign-in. */
    readonly resumeStored?: boolean;
  }): Promise<E2eeEngineStatus>;
  /**
   * Non-null while this device has moved off an earlier MLS ciphersuite and
   * not enrolled again (status "needs-enrollment"): the UI shows upgrade
   * copy instead of first-time copy. `superseded` counts the read-only
   * conversations kept. Enrolling still asks for at most one signature
   * (`needsNewDevice()` is true, so a combined sign-in can carry it).
   */
  getUpgrade(): { superseded: number } | null;
  /** Pull the inbox and all groups. Explicit rechecks also refresh roster hints. */
  sync(options?: { readonly recheckInbox?: boolean }): Promise<void>;
  dispose(): void;

  // conversations
  checkEligibility(profileIds: string[]): Promise<E2eeEligibility[]>;
  createConversation(input: {
    profileIds: string[];
    kind: "dm" | "group";
    name?: string | null;
    /** Abort creation if any chosen recipient's key claim is refused. */
    requireAllRecipients?: boolean;
  }): Promise<string>; // g
  findDm(profileId: string): string | null;
  send(
    g: string,
    input: {
      text: string;
      mentions?: string[];
      reply?: string | null;
      files?: File[];
    }
  ): Promise<void>;
  /**
   * Sends one message moved from an unencrypted DM, labelled imported, with
   * no push notification. A copy already in the chat is skipped (resolves).
   */
  sendImported(
    g: string,
    input: {
      text: string;
      imported: E2eeImported;
      reply?: string | null;
      files?: File[];
    }
  ): Promise<void>;
  createPoll?(g: string, poll: PollDefinition): Promise<void>;
  updatePoll?(g: string, id: string, options: number[] | null): Promise<void>;
  edit(g: string, id: string, text: string): Promise<void>;
  remove(g: string, id: string): Promise<void>; // delete own message
  react(g: string, id: string, reaction: string, on: boolean): Promise<void>;
  markRead(g: string): void;
  setConversationPinned(g: string, pinned: boolean): Promise<void>;
  moveConversationPin(thread: string, target: string): Promise<void>;
  rename(g: string, name: string): Promise<void>;
  addMembers(g: string, profileIds: string[]): Promise<E2eeEligibility[]>;
  removeMember(g: string, profileId: string): Promise<void>;
  setAdmin(g: string, profileId: string, admin: boolean): Promise<void>;
  leave(g: string): Promise<void>;
  /**
   * A new conversation with the same people (and name), returning its g. On
   * a "superseded" conversation it creates the successor on the current
   * suite once and returns the same g on later calls; people who cannot be
   * reached yet are skipped (E2EE_NO_DEVICES when nobody can be).
   */
  restart(g: string): Promise<string>;
  /**
   * Sends a copy of an unsent message (E2eeMessage.unsent) in the
   * conversation that continues `g` (as `restart(g)` returns it: the linked
   * successor, or a new one), then deletes the unsent copy. Text, mentions
   * and attachments are kept; a reply is not (it points into `g`). Returns
   * where the copy went. Concurrent calls share one send; a message that is
   * not unsent fails with E2EE_NO_MESSAGE.
   */
  resendUnsent(g: string, id: string): Promise<{ g: string; id: string }>;
  /** Deletes an unsent message from this device; nothing was ever sent. */
  discardUnsent(g: string, id: string): Promise<void>;
  /**
   * Reports the message as the reader sees it (its latest edit, signed);
   * `includeOriginal` also sends the original of an edited message.
   */
  report(
    g: string,
    id: string,
    reason: string,
    notes?: string,
    options?: { includeOriginal?: boolean }
  ): Promise<void>;
  /** Exactly what `report` would send, decoded from the signed payloads. */
  reportPreview(
    g: string,
    id: string
  ): E2eeReportPreview | Promise<E2eeReportPreview>;
  /** Page already processed local records; no ciphertext replay. */
  loadHistory?(
    g: string,
    options?: HistoryPageOptions & { around?: string }
  ): Promise<void>;
  getMessage?(g: string, id: string): Promise<E2eeMessage | null>;
  findImportedMessage?(
    g: string,
    waveId: string,
    dropId: string,
    part: number
  ): Promise<E2eeMessage | null>;
  search(
    query: string,
    g?: string,
    signal?: AbortSignal
  ): Promise<E2eeMessage[]>; // local only
  getAttachment(
    g: string,
    id: string,
    blob: string,
    signal?: AbortSignal
  ): Promise<Blob>;

  // devices
  /** Trusts the device's wallet for its owner, then adds it to their chats. */
  trustDevice(deviceKey: string): Promise<void>;
  /** Dismisses the untrusted-device notice; the device stays out. */
  ignoreDevice(deviceKey: string): Promise<void>;
  revokeDevice(deviceKey: string): Promise<void>;
  renameThisDevice(label: string): Promise<void>; // local label only is fine
  /** Renames one of this profile's devices on the server and reloads the list. */
  renameDevice(deviceKey: string, label: string): Promise<void>;

  // post-quantum device approval (D258(b)); subscribe() notifies changes
  /** Snapshot of this profile's post-quantum approval state. */
  getPqState(): E2eePqState;
  refreshPqFirstEnrolment(): Promise<void>;
  actOnPqFirstEnrolment(input: E2eePqFirstDecision): Promise<void>;
  /** Request only. Wallet signs the exact proposal and the request intent. */
  enrolPq(input: {
    recoverySecret: Uint8Array;
    expectedBackupId: string;
    keepDeviceKeys: string[];
    /** Active list shown at confirmation, including unchecked devices. */
    confirmedDeviceKeys?: string[];
    onProgress?: (progress: E2eePqProgress) => void;
    signal?: AbortSignal;
  }): Promise<E2eePqEnrolResult>;
  /**
   * Approves the one device of this profile whose approval code was typed:
   * a pending one, or an approved one whose approval names no approval key
   * yet (`unboundOwnDevices`). Resolves with its device key.
   * E2EE_PQ_CODE_NO_MATCH when no device, or more than one, has that code.
   */
  approveOwnDevice(code: string): Promise<string>;
  /**
   * Approves this device with the root key of the backup's recovery secret.
   * E2EE_PQ_WRONG_RECOVERY_CODE when it is not the enrolment's root.
   */
  approveThisDeviceWithRecoveryCode(recoverySecret: Uint8Array): Promise<void>;
  /**
   * Accepts the person's post-quantum key the user saw (`needsAccept`).
   * E2EE_PQ_KEY_CHANGED when the server's current enrolment is another one.
   */
  acceptPqKey(profileId: string, enrolmentId: string): Promise<void>;
  /**
   * Ignores the person's key change to `enrolmentId`: its banners go away
   * and their devices stay out. A later key change shows again.
   */
  ignorePqKey(profileId: string, enrolmentId: string): Promise<void>;
  /**
   * Signs, in the page, the approvals that wait because the signing worker
   * can't run here (`signingWaits`): renewals and the rest of an enrolment,
   * after making this device's approval key when that waited too.
   */
  finishPqSigning(): Promise<void>;
}

/** The SLH-DSA operations the engine uses (lib/e2ee/pq/signer.ts). */
export type E2eePqSigner = Pick<
  PqSigner,
  | "publicKeyFromSeed"
  | "sign"
  | "verify"
  | "rootSeedFromRecoverySecret"
  | "canSignInBackground"
>;

export interface E2eeEngineDeps {
  profileId: string;
  wallet: string; // active profile + its connected wallet
  origin: string; // grant origin (2.1)
  platform: "web" | "desktop" | "phone";
  /** Name for a new device, e.g. "Chrome on Windows" (default "Device"). */
  deviceLabel?: string;
  signTypedData: (td: {
    domain: object;
    types: object;
    primaryType: string;
    message: object;
  }) => Promise<string>;
  api: E2eeApiClient; // REST client (section 4)
  lookupReads?: LookupReads;
  resolveProfiles: (
    profileIds: string[],
    resume?: boolean
  ) => Promise<
    Record<
      string,
      { handle: string | null; pfp: string | null; wallets: string[] }
    >
  >;
  verifyContractSignature?: (
    wallet: string,
    hash: string,
    sig: string
  ) => Promise<boolean>;
  onWake?: (
    listener: (event: { type: string; data: unknown }) => void
  ) => () => void; // WS events
  now?: () => number;
  /**
   * Monotonic milliseconds for durations that must not follow changes to
   * the device clock (the self-group claim budget). Defaults to `now` when
   * that is given (tests), else performance.now().
   */
  monotonic?: () => number;
  storage?: E2eeStorage; // default IndexedDB; tests inject memory
  loadWasm?: () => Promise<WasmModule>; // default fetch public/e2ee wasm
}

// ---------------------------------------------------------------------------
// Engine-side extensions (optional; the section 12 interface above is complete
// without them).
// ---------------------------------------------------------------------------

export interface E2eeTimerHandle {
  readonly id: number;
}

/** Timer source; tests inject a controllable one. */
export interface E2eeScheduler {
  setTimeout(callback: () => void, ms: number): E2eeTimerHandle;
  clearTimeout(handle: E2eeTimerHandle): void;
}

export interface E2eeEngineExtraDeps {
  scheduler?: E2eeScheduler;
  /** Uniform [0, 1) source for the 8.4/8.5 random delays. */
  random?: () => number;
  /** Clients refuse Welcomes whose inviter they blocked (7.1). */
  isBlocked?: (profileId: string) => boolean | Promise<boolean>;
  /** Disable the polling fallback (tests drive sync explicitly). */
  polling?: boolean;
  /**
   * Called once when a write is refused because another engine (another tab)
   * persisted newer state. The engine has stopped; the host should dispose it.
   */
  onStateConflict?: () => void;
  /** Encrypted-backup local state; wiped with the device (default IndexedDB). */
  backupState?: BackupStateStore;
  /**
   * Read-state sync between this profile's own devices (D175, P60): create
   * a self group and send read positions. Joining self groups and applying
   * what siblings send happen either way.
   */
  readSync?: boolean;
  /**
   * Post-quantum approval signer (D258(b)); default: a Web Worker signer
   * made on first use. Tests inject an in-thread or a fake one.
   */
  pqSigner?: E2eePqSigner;
  /** Where this device keeps its approval key; default IndexedDB. */
  pqApprovalKeyStore?: PqApprovalKeyStore;
}

export type E2eeEngineOptions = E2eeEngineDeps & E2eeEngineExtraDeps;

export interface E2eeEngineExt extends E2eeEngine {
  /** Copies of the decrypted history for the encrypted backup (no MLS state). */
  backupHistory(): Promise<BackupHistory> | BackupHistory;
  /** Merges restored history; unknown chats are added read-only. */
  importBackupHistory(
    history: BackupHistory
  ): Promise<{ conversations: number; messages: number }>;
  /** Tells the engine which conversation is on screen (5 s polling). */
  setOpenConversation(g: string | null): void;
  /** Resolves when no operation or background task is in flight. */
  idle(): Promise<void>;
  /** Sends unsent read positions now (the page or app is going away). */
  flushReadSync(): Promise<void>;
  /**
   * Stops taking in new history (sync, polling, wake events) until
   * resumeIncoming(), and resolves once work in flight has settled: a final
   * backup then holds everything (sign-out, before local data is removed).
   */
  pauseIncoming(): Promise<void>;
  resumeIncoming(): void;
}
