/**
 * Local mirror of the contract 4.1 OpenAPI schemas (ApiE2ee*). The engine keeps
 * these local types so it does not depend on the generated client layout; the
 * generated models (when present) are structurally identical.
 */

import type { E2eeEligibilityReason } from "./types";

export type ApiE2eePlatform = "web" | "desktop" | "phone";

export interface ApiE2eeDeviceGrant {
  /**
   * 1 (or absent): MlsDeviceGrant v1, one signed `ciphersuite`. 2: v2, a
   * signed suite set in `ciphersuites` (D172).
   */
  version?: 1 | 2;
  wallet: string;
  device_key: string;
  /** v1: the signed suite; v2: the lowest entry of `ciphersuites`. */
  ciphersuite: number;
  /** v2: the signed suites, strictly ascending (1 to 4). */
  ciphersuites?: number[];
  issued_at: number;
  expires_at: number;
  origin: string;
}

export interface ApiE2eeDeviceRevocation {
  revoker_device_key: string;
  revoked_at: number;
  signature: string;
}

export interface ApiE2eeDevice {
  device_key: string;
  profile_id: string;
  grant: ApiE2eeDeviceGrant;
  grant_id: string;
  wallet_signature: string;
  verified_via: string;
  label: string;
  platform: string;
  created_at: number;
  last_seen_at: number | null;
  revoked_at: number | null;
  revocation: ApiE2eeDeviceRevocation | null;
  /**
   * Combined sign-in grant (NC8): the exact SIWE message the wallet signed.
   * Then wallet_signature is its EIP-191 signature and grant_id its EIP-191
   * hash. Absent or null for EIP-712 MlsDeviceGrant grants.
   */
  grant_message?: string | null;
  /**
   * D258(b): the device's announced post-quantum approval key (32 bytes,
   * hex), or null before it announced one. Absent from servers older than
   * device approval.
   */
  approval_public_key?: string | null;
  /**
   * D258(b): the server's verdict on the device's latest approval under its
   * profile's current enrolment, or null when it has none. Clients verify
   * for themselves (lib/e2ee/pq/validity.ts); listings carry no signatures.
   */
  pq?: ApiE2eeDevicePq | null;
}

/** The server's summary of a device's latest KeyGrant v3 (contract 7). */
interface ApiE2eeDevicePq {
  grant_id: string;
  approval_key_hash: string;
  signer_key_hash: string;
  issued_at: number;
  expires_at: number;
  approved: boolean;
}

export interface ApiE2eeRegisterDeviceRequest {
  grant: ApiE2eeDeviceGrant;
  wallet_signature: string;
  label?: string;
  platform: string;
}

/** Registers the MLS key a combined sign-in grant also granted (NC8). */
export interface ApiE2eeRegisterLoginGrantDeviceRequest {
  grant_id: string;
  label?: string;
  platform: string;
}

export interface ApiE2eeRevokeDeviceRequest {
  revoker_device_key: string;
  revoked_at: number;
  signature: string;
}

export interface ApiE2eeKeyPackageUpload {
  data: string;
  last_resort: boolean;
  expires_at: number;
}

export interface ApiE2eeUploadKeyPackagesRequest {
  key_packages: ApiE2eeKeyPackageUpload[];
  /**
   * Deletes the device's own unclaimed one-time KeyPackages of the uploaded
   * suites in the same transaction (P60 §2 rule 6). An API from before the
   * field refuses it with a 400.
   */
  replace_one_time?: boolean;
}

export interface ApiE2eeKeyPackageStatus {
  device_key: string;
  one_time_available: number;
  last_resort_expires_at: number | null;
}

export interface ApiE2eeMe {
  profile_id: string;
  devices: ApiE2eeDevice[];
  key_packages: ApiE2eeKeyPackageStatus[];
  max_devices: number;
  /** Absent from servers older than the attachment switch (they accept them). */
  attachments_enabled?: boolean;
  /**
   * D258(b): when devices without a post-quantum approval stop joining chats
   * (ms), or null while no cutoff is set. Absent from older servers.
   */
  pq_cutoff_at?: number | null;
  /** D258(b): this profile's current enrolment id, or null. */
  pq_enrolment_id?: string | null;
  /** Legacy clients may never initiate first enrolment. */
  pq_enrolment_enabled?: boolean;
  pq_first_enrolment_version?: number;
  pq_first_enrolment_enabled?: boolean;
  pq_first_enrolment_pending?: boolean;
}

export interface ApiE2eeClaimTarget {
  profile_id: string;
  device_keys?: string[];
}

export interface ApiE2eeClaimKeyPackagesRequest {
  targets: ApiE2eeClaimTarget[];
  group?: string;
  claimer_device_key: string;
  /** The group's MLS suite; omitted means 0x004F (D172). */
  ciphersuite?: number;
  /**
   * D258(b) section 6: the claimer checks device approvals itself, so the
   * server returns every device it would hand out (each with its `pq`
   * summary) instead of leaving out the ones it would not trust.
   */
  pq_aware?: boolean;
}

interface ApiE2eeClaimedKeyPackage {
  device: ApiE2eeDevice;
  key_package: string;
  last_resort: boolean;
}

export type ApiE2eePolicyStatus = "OK" | "POLICY" | "BLOCKED" | "NO_DEVICES";

export interface ApiE2eeClaimResult {
  profile_id: string;
  status: ApiE2eePolicyStatus;
  key_packages: ApiE2eeClaimedKeyPackage[];
}

export interface ApiE2eeClaimKeyPackagesResponse {
  results: ApiE2eeClaimResult[];
}

export interface ApiE2eeEligibilityRequest {
  profile_ids: string[];
  /** Count only devices that can join groups of this suite (D172). */
  ciphersuite?: number;
}

export interface ApiE2eeEligibilityItem {
  profile_id: string;
  status: ApiE2eePolicyStatus;
  active_devices: number;
  /** Shared DM admission code behind POLICY or BLOCKED; absent otherwise. */
  reason?: E2eeEligibilityReason | null;
}

export interface ApiE2eeEligibilityResponse {
  results: ApiE2eeEligibilityItem[];
}

export interface ApiE2eeCreateGroupRequest {
  group: string;
  commit_key: string;
  creator_device_key: string;
}

export interface ApiE2eeRosterDevice {
  device_key: string;
  profile_id: string;
  joined_epoch: number;
}

export interface ApiE2eeGroup {
  group: string;
  epoch: number;
  commit_key: string;
  last_seq: number;
  created_at: number;
  updated_at: number;
  roster: ApiE2eeRosterDevice[];
}

export interface ApiE2eeWelcomeUpload {
  data: string;
  ratchet_tree?: string;
  targets: string[];
}

export type ApiE2eeEntryKind = "commit" | "proposal";

export interface ApiE2eeSubmitEntryRequest {
  kind: ApiE2eeEntryKind;
  epoch: number;
  data: string;
  entry_hash: string;
  epoch_commitment: string;
  next_commit_key: string;
  signature: string;
  sender_device_key: string;
  roster_add?: string[];
  roster_remove?: string[];
  welcome?: ApiE2eeWelcomeUpload;
}

export interface ApiE2eeLogItem {
  seq: number;
  type: "entry" | "message";
  epoch: number;
  kind: ApiE2eeEntryKind | null;
  data: string;
  entry_hash: string | null;
  epoch_commitment: string | null;
  next_commit_key: string | null;
  signature: string | null;
  roster_add: string[];
  roster_remove: string[];
  epoch_fp: string | null;
  created_at: number;
}

export interface ApiE2eeLogPage {
  items: ApiE2eeLogItem[];
  next_after_seq: number | null;
  group: ApiE2eeGroup;
}

export type ApiE2eeNotifyKind = "message" | "mention" | "reply";

export interface ApiE2eeNotifyHint {
  profile_id: string;
  kind: ApiE2eeNotifyKind;
}

export interface ApiE2eeSendMessageRequest {
  epoch: number;
  data: string;
  epoch_fp: string;
  sender_device_key: string;
  notify?: ApiE2eeNotifyHint[];
}

export interface ApiE2eeSendMessageResponse {
  seq: number;
  created_at: number;
}

export interface ApiE2eeRosterRepairRequest {
  epoch: number;
  device_keys: string[];
  requester_device_key: string;
  signature: string;
}

export interface ApiE2eeWelcome {
  id: string;
  group: string;
  epoch: number;
  data: string;
  ratchet_tree: string | null;
  added_by_profile_id: string;
  added_by_device_key: string;
  created_at: number;
}

export interface ApiE2eeDeviceGroup {
  group: string;
  epoch: number;
  last_seq: number;
  joined_epoch: number;
  updated_at: number;
}

export interface ApiE2eeCreateBlobRequest {
  group: string;
  uploader_device_key: string;
  size: number;
  chunk_count: number;
}

export interface ApiE2eeBlob {
  blob_id: string;
  group: string;
  size: number;
  chunk_count: number;
  complete: boolean;
  created_at: number;
}

export interface ApiE2eeBlobChunk {
  data: string;
}

export interface ApiE2eeReportRequest {
  group: string;
  epoch: number;
  body: string;
  signature: string;
  sender_device_key: string;
  reporter_device_key: string;
  reason: string;
  notes?: string;
}

export interface ApiE2eeReport {
  id: string;
  verified: boolean;
  sender_profile_id: string | null;
  created_at: number;
}

// ---------------------------------------------------------------------------
// Post-quantum device approval (D258(b), contract v1.1 section 7)
// ---------------------------------------------------------------------------

/** POST /e2ee/devices/{device_key}/pq-key (contract 2.3). */
export interface ApiE2eePqKeyRequest {
  /** 32 bytes, `0x` + 64 lowercase hex. */
  approval_public_key: string;
  /** Ed25519 by the device key over the announcement digest, `0x` + 128 hex. */
  signature: string;
}

/** The signed fields of a `PqEnrolment` (contract 2.1), as the API carries them. */
export interface ApiE2eePqEnrolmentFields {
  wallet: string;
  profile: string;
  key_type: number;
  root_key_hash: string;
  control_key_hash: string;
  previous_root_key_hash: string;
  device_set: string;
  nonce: string;
  issued_at: number;
}

export interface ApiE2eePqFirstRequest {
  version: 1;
  proposal: ApiE2eePqEnrolmentRequest & { expected_backup_id: string };
  device_key: string;
  signature: string;
}

export interface ApiE2eePqFirstAction {
  version: 1;
  request_id: string;
  action: "acknowledge" | "confirm" | "cancel";
  actor: string;
  challenge: string;
  signature: string;
}

export interface ApiE2eePqFirstNotice {
  request_id: string;
  device_key: string;
  root_key_hash: string;
  primary_wallet: string;
  expected_backup_id: string;
  status:
    | "pending"
    | "waiting"
    | "ready"
    | "cancelled"
    | "frozen"
    | "expired"
    | "activated";
  created_at: number;
  expires_at: number;
  confirm_after: number | null;
  acknowledged_by: string | null;
  challenge: string;
  confirm_challenge: string | null;
  eligible_actors: string[];
  cancel_actors: string[];
}

export interface ApiE2eePqFirstState {
  version: 1;
  profile_id: string;
  enabled: boolean;
  primary_wallet: string | null;
  has_independent_proof: boolean;
  request: ApiE2eePqFirstNotice | null;
}

/** POST /e2ee/pq/enrolments. */
export interface ApiE2eePqEnrolmentRequest {
  /** When supplied, create only against this active backup generation. */
  expected_backup_id?: string;
  enrolment: ApiE2eePqEnrolmentFields;
  /** The confirmed device set behind `device_set` (1 to 10 keys). */
  device_keys: string[];
  wallet_signature: string;
}

export interface ApiE2eePqEnrolment {
  id: string;
  profile_id: string;
  wallet: string;
  key_type: number;
  root_key_hash: string;
  control_key_hash: string;
  previous_root_key_hash: string;
  device_set: string;
  nonce: string;
  device_keys: string[];
  issued_at: number;
  wallet_signature: string;
  verified_via: string;
  created_at: number;
  /** The enrolment this one replaced (a wallet reset, contract 4), or null. */
  reset_of: string | null;
}

/** The signed fields of a `KeyGrant` v3 (contract 2.2), as the API carries them. */
export interface ApiE2eePqGrantFields {
  version: 3;
  profile: string;
  enrolment: string;
  device_key: string;
  approval_key_hash: string;
  ciphersuites: number[];
  issued_at: number;
  expires_at: number;
  signer_key_hash: string;
}

/** POST /e2ee/pq/grants. */
export interface ApiE2eePqGrantRequest {
  grant: ApiE2eePqGrantFields;
  /** The signer's public key (32 bytes, hex). */
  signer_public_key: string;
  /** SLH-DSA-SHAKE-128s over the grant id, standard base64 (7,856 bytes). */
  signature: string;
}

/** A stored KeyGrant v3; every stored grant is version 3. */
export interface ApiE2eePqGrant {
  id: string;
  seq: number;
  profile_id: string;
  enrolment_id: string;
  device_key: string;
  approval_key_hash: string;
  ciphersuites: number[];
  issued_at: number;
  expires_at: number;
  signer_key_hash: string;
  signer_public_key: string;
  signature: string;
  /** When the server stored it (ms): the time validity is judged at. */
  created_at: number;
}

interface ApiE2eePqPreviousEnrolment {
  id: string;
  root_key_hash: string;
  created_at: number;
  superseded_at: number;
}

/** A device of the profile as approval validity needs it. */
interface ApiE2eePqProfileDevice {
  device_key: string;
  created_at: number;
  revoked_at: number | null;
  approval_public_key: string | null;
  approval_key_signature: string | null;
}

/** GET /e2ee/profiles/{profile_id}/pq. */
export interface ApiE2eePqProfile {
  profile_id: string;
  enrolment: ApiE2eePqEnrolment | null;
  previous_enrolments: ApiE2eePqPreviousEnrolment[];
  /** Grants under the current enrolment, `seq` ascending. */
  grants: ApiE2eePqGrant[];
  devices: ApiE2eePqProfileDevice[];
  /** The cutoff (ms), or null while none is set. */
  cutoff_at: number | null;
}
