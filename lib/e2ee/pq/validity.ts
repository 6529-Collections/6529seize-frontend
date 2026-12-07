/**
 * Which of a profile's devices its post-quantum approvals approve (D258(b),
 * contract v1.1 section 3), computed as the server computes it, and the
 * wallet signature of its enrolment (section 2.1).
 *
 * Validity walks the grants of the current enrolment in server order and
 * keeps the map K of signer keys: the root key (never bound to a device),
 * the control key (bound to the device of the first valid grant naming it,
 * and until then signing only that grant) and each approval key a valid
 * grant introduces. A grant is valid when it
 * chains to the enrolment, its signer is in K and was not revoked when the
 * grant was stored, its fields hold at that time, its SLH-DSA signature
 * verifies and the approval key it names is the device's announced one. A
 * device is approved now when its latest valid grant is unexpired and the
 * device is not revoked.
 */
import { hashTypedData, keccak256, recoverTypedDataAddress } from "viem";
import type { ApiE2eePqEnrolment, ApiE2eePqGrant } from "../api-types";
import { base64ToBytes, hexToBytes, isHex, utf8Encode } from "../bytes";
import type { GrantVerification } from "../grant";
import {
  announcementDigest,
  buildEnrolmentTypedData,
  checkEnrolmentFields,
  checkKeyGrantFields,
  enrolmentFieldsOf,
  enrolmentId,
  keyGrantFieldsOf,
  keyGrantId,
  keyHash,
  PQ_SIGNATURE_BYTES,
  PQ_SIGNATURE_CONTEXT,
  ZERO32,
  type PqEnrolmentProblem,
  type PqGrantFieldProblem,
} from "./records";
import type { PqSigner } from "./signer";

/** Pure SLH-DSA-SHAKE-128s verification, empty context (contract 0). */
export type SlhDsaVerify = (
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array
) => Promise<boolean>;

/** The verifier of a `PqSigner` (its WebAssembly module, about 2 ms a call). */
export const slhDsaVerifierOf =
  (signer: Pick<PqSigner, "verify">): SlhDsaVerify =>
  (publicKey, message, signature) =>
    signer.verify(publicKey, message, PQ_SIGNATURE_CONTEXT, signature);

/** Ed25519 check of an approval-key announcement (contract 2.3). */
export type AnnouncementVerify = (
  deviceKey: string,
  digest: string,
  signature: string
) => Promise<boolean>;

/**
 * What validity needs of a device: the shape of `ApiE2eePqProfileDevice`,
 * optionally with its registered wallet-grant suites.
 */
export interface PqDeviceFacts {
  readonly device_key: string;
  /** ms */
  readonly created_at: number;
  /** ms, or null while the device is active. */
  readonly revoked_at: number | null;
  /** The announced approval key (32 bytes, hex), or null. */
  readonly approval_public_key: string | null;
  /** Checked only when `verifyAnnouncement` is given. */
  readonly approval_key_signature?: string | null;
  /**
   * The device's registered wallet-grant suites. When given, a grant must
   * name exactly these (contract 2.2). Only a check of a grant being posted
   * passes them: replays of stored grants never compare them with the
   * device's current registration (contract v1.2 section 10.2), and the pq
   * listing does not carry them.
   */
  readonly ciphersuites?: readonly number[];
}

export type PqGrantProblem =
  | "no-enrolment"
  | "enrolment"
  | "profile"
  | "other-enrolment"
  | "id-mismatch"
  | PqGrantFieldProblem
  | "unknown-signer"
  | "signer-revoked"
  | "control-key-unbound"
  | "unknown-device"
  | "ciphersuites-mismatch"
  | "approval-key-not-announced"
  | "approval-key-mismatch"
  | "approval-key-is-root"
  | "approval-key-bound"
  | "bad-signature";

export interface PqGrantVerdict {
  readonly grant: ApiE2eePqGrant;
  readonly valid: boolean;
  /** Why the grant is invalid; null when valid. */
  readonly reason: PqGrantProblem | null;
}

export interface PqKeyEntry {
  readonly keyHash: string;
  readonly role: "root" | "control" | "approval";
  /** The device the key belongs to; null for the root and an unbound control key. */
  readonly deviceKey: string | null;
}

export type PqEnrolmentCheck = PqEnrolmentProblem | "profile" | "id-mismatch";

export interface PqValidity {
  /** The current enrolment's id, recomputed; null without an enrolment. */
  readonly enrolmentId: string | null;
  /** Why the enrolment record itself is unusable; null when it is fine. */
  readonly enrolmentProblem: PqEnrolmentCheck | null;
  /** Every grant, `seq` ascending, with its verdict. */
  readonly grants: readonly PqGrantVerdict[];
  /** K after the last grant, by key hash. */
  readonly keys: ReadonlyMap<string, PqKeyEntry>;
  /** Each device's latest valid grant (by seq), by device key. */
  readonly latestValidGrants: ReadonlyMap<string, ApiE2eePqGrant>;
  /** Device keys approved at `nowMs`. */
  readonly approved: ReadonlySet<string>;
}

/** Remembers grants whose SLH-DSA signature verified. */
export interface PqVerifiedGrantCache {
  has(key: string): boolean;
  add(key: string): void;
}

/** Insertion-ordered, oldest entries dropped past `limit`. */
export function createPqVerifiedGrantCache(limit = 4096): PqVerifiedGrantCache {
  const entries = new Set<string>();
  return {
    has: (key) => entries.has(key),
    add(key) {
      entries.delete(key);
      entries.add(key);
      while (entries.size > limit) {
        const oldest = entries.values().next();
        if (oldest.done === true) break;
        entries.delete(oldest.value);
      }
    },
  };
}

const sharedCache = createPqVerifiedGrantCache();

export interface PqValidityInput {
  readonly profileId: string;
  /** The profile's current enrolment, or null. */
  readonly enrolment: ApiE2eePqEnrolment | null;
  /** Its grants under that enrolment; sorted by `seq` here. */
  readonly grants: readonly ApiE2eePqGrant[];
  /**
   * The profile's devices, revoked ones included (an
   * `ApiE2eePqProfileDevice` list as served).
   */
  readonly devices: readonly PqDeviceFacts[];
  /** The clock `approved` is judged at (ms). */
  readonly nowMs: number;
  readonly verify: SlhDsaVerify;
  /**
   * When given, an announced approval key counts only if its Ed25519
   * announcement verifies.
   */
  readonly verifyAnnouncement?: AnnouncementVerify;
  /** Defaults to one cache shared by the page. */
  readonly cache?: PqVerifiedGrantCache;
}

interface Walk {
  readonly profileId: string;
  readonly enrolmentId: string;
  readonly devices: ReadonlyMap<string, PqDeviceFacts>;
  readonly keys: Map<string, PqKeyEntry>;
  readonly announced: (deviceKey: string) => Promise<string | null>;
  readonly verify: SlhDsaVerify;
  readonly cache: PqVerifiedGrantCache;
}

const lower = (value: string): string => value.toLowerCase();

/**
 * @api Whether a key of K may sign at `atMs`. The root and an unbound
 * control key always may. A device's key may until that device's
 * revocation: revoked at or before `atMs`, it signs nothing from then on. A
 * key bound to a device that `devices` (lower-case keys) does not list never
 * may (contract v1.5 section 13: a missing device is unknown, never
 * trusted). Exported for its test: no record the walk accepts binds a key to
 * an unlisted device.
 */
export function isPqKeyActiveAt(
  devices: ReadonlyMap<string, Pick<PqDeviceFacts, "revoked_at">>,
  entry: Pick<PqKeyEntry, "deviceKey">,
  atMs: number
): boolean {
  if (entry.deviceKey === null) {
    return true;
  }
  const device = devices.get(entry.deviceKey);
  if (device === undefined) {
    return false;
  }
  return device.revoked_at === null || device.revoked_at > atMs;
}

function sameSuites(
  left: readonly number[],
  right: readonly number[]
): boolean {
  return (
    left.length === right.length &&
    left.every((suite, index) => suite === right[index])
  );
}

const cacheKey = (grant: ApiE2eePqGrant, id: string): string =>
  `${id}|${lower(grant.signer_public_key)}|${keccak256(utf8Encode(grant.signature))}`;

async function verifySignature(
  walk: Walk,
  grant: ApiE2eePqGrant,
  id: string
): Promise<boolean> {
  const key = cacheKey(grant, id);
  if (walk.cache.has(key)) {
    return true;
  }
  let signature: Uint8Array;
  try {
    signature = base64ToBytes(grant.signature);
  } catch {
    return false;
  }
  if (signature.length !== PQ_SIGNATURE_BYTES) {
    return false;
  }
  let ok: boolean;
  try {
    ok = await walk.verify(
      hexToBytes(lower(grant.signer_public_key)),
      hexToBytes(id),
      signature
    );
  } catch {
    ok = false;
  }
  if (ok) {
    walk.cache.add(key);
  }
  return ok;
}

/** The grant's record: profile, enrolment, fields at storage time and id. */
function checkRecord(
  walk: Walk,
  grant: ApiE2eePqGrant
): { problem: PqGrantProblem } | { id: string } {
  if (grant.profile_id !== walk.profileId) return { problem: "profile" };
  if (lower(grant.enrolment_id) !== walk.enrolmentId) {
    return { problem: "other-enrolment" };
  }
  const fields = keyGrantFieldsOf(grant);
  const fieldProblem = checkKeyGrantFields(fields, grant.created_at);
  if (fieldProblem !== null) return { problem: fieldProblem };
  const id = keyGrantId(fields);
  return id === lower(grant.id) ? { id } : { problem: "id-mismatch" };
}

/**
 * The signer: its key hashes to signerKeyHash, is in K and was active. A
 * control key not yet bound to a device signs only its own binding grant,
 * the one naming it as the approval key (contract v1.2 section 10.1); that
 * the device announced it is checked with the device.
 */
function checkSigner(walk: Walk, grant: ApiE2eePqGrant): PqGrantProblem | null {
  const signerHash = lower(grant.signer_key_hash);
  if (
    !isHex(lower(grant.signer_public_key), 32) ||
    keyHash(grant.signer_public_key) !== signerHash
  ) {
    return "signer-key-hash";
  }
  const signer = walk.keys.get(signerHash);
  if (signer === undefined) return "unknown-signer";
  if (!isPqKeyActiveAt(walk.devices, signer, grant.created_at)) {
    return "signer-revoked";
  }
  const unboundControl = signer.role === "control" && signer.deviceKey === null;
  return unboundControl && lower(grant.approval_key_hash) !== signerHash
    ? "control-key-unbound"
    : null;
}

/** The device and the approval key the grant names (announced, unbound). */
async function checkDevice(
  walk: Walk,
  grant: ApiE2eePqGrant
): Promise<PqGrantProblem | null> {
  const deviceKey = lower(grant.device_key);
  const device = walk.devices.get(deviceKey);
  if (device === undefined) return "unknown-device";
  if (
    device.ciphersuites !== undefined &&
    !sameSuites(grant.ciphersuites, device.ciphersuites)
  ) {
    return "ciphersuites-mismatch";
  }
  const approvalHash = lower(grant.approval_key_hash);
  if (approvalHash === ZERO32) return null;
  const announced = await walk.announced(deviceKey);
  if (announced === null) return "approval-key-not-announced";
  if (announced !== approvalHash) return "approval-key-mismatch";
  const bound = walk.keys.get(approvalHash);
  if (bound?.role === "root") return "approval-key-is-root";
  const boundTo = bound?.deviceKey ?? null;
  return boundTo !== null && boundTo !== deviceKey
    ? "approval-key-bound"
    : null;
}

/** Everything but the signature, cheapest first; the id when it holds. */
async function checkGrant(
  walk: Walk,
  grant: ApiE2eePqGrant
): Promise<{ problem: PqGrantProblem } | { id: string }> {
  const record = checkRecord(walk, grant);
  if ("problem" in record) return record;
  const problem = checkSigner(walk, grant) ?? (await checkDevice(walk, grant));
  return problem === null ? record : { problem };
}

function bindApprovalKey(walk: Walk, grant: ApiE2eePqGrant): void {
  const approvalHash = lower(grant.approval_key_hash);
  if (approvalHash === ZERO32) {
    return;
  }
  const existing = walk.keys.get(approvalHash);
  walk.keys.set(approvalHash, {
    keyHash: approvalHash,
    role: existing?.role ?? "approval",
    deviceKey: lower(grant.device_key),
  });
}

/** keyHash of each device's announced key, verified when asked (lazy). */
function announcedKeys(
  devices: ReadonlyMap<string, PqDeviceFacts>,
  verifyAnnouncement: AnnouncementVerify | undefined
): (deviceKey: string) => Promise<string | null> {
  const memo = new Map<string, Promise<string | null>>();
  const read = async (deviceKey: string): Promise<string | null> => {
    const device = devices.get(deviceKey);
    const publicKey = device?.approval_public_key ?? null;
    if (publicKey === null || !isHex(lower(publicKey), 32)) {
      return null;
    }
    const hash = keyHash(publicKey);
    if (verifyAnnouncement === undefined) {
      return hash;
    }
    const signature = device?.approval_key_signature ?? null;
    if (signature === null) {
      return null;
    }
    try {
      const ok = await verifyAnnouncement(
        deviceKey,
        announcementDigest(deviceKey, hash),
        lower(signature)
      );
      return ok ? hash : null;
    } catch {
      return null;
    }
  };
  return (deviceKey) => {
    let pending = memo.get(deviceKey);
    if (pending === undefined) {
      pending = read(deviceKey);
      memo.set(deviceKey, pending);
    }
    return pending;
  };
}

/** The enrolment's id, or why it cannot anchor any grant. */
function checkEnrolment(
  profileId: string,
  enrolment: ApiE2eePqEnrolment
): { id: string } | { problem: PqEnrolmentCheck } {
  if (enrolment.profile_id !== profileId) return { problem: "profile" };
  const fields = enrolmentFieldsOf(enrolment);
  const problem = checkEnrolmentFields(fields, enrolment.device_keys);
  if (problem !== null) return { problem };
  let id: string;
  try {
    id = enrolmentId(fields);
  } catch {
    return { problem: "wallet" };
  }
  return id === lower(enrolment.id) ? { id } : { problem: "id-mismatch" };
}

/** Whether a device whose latest valid grant is `grant` is approved now. */
export const isApprovedAt = (
  grant: ApiE2eePqGrant | undefined,
  device: Pick<PqDeviceFacts, "revoked_at"> | undefined,
  nowMs: number
): boolean =>
  grant !== undefined &&
  device?.revoked_at === null &&
  grant.expires_at * 1000 > nowMs;

const bySeq = (grants: readonly ApiE2eePqGrant[]): ApiE2eePqGrant[] =>
  [...grants].sort((left, right) => left.seq - right.seq);

/** Contract section 3 for one profile. */
export async function evaluatePqValidity(
  input: PqValidityInput
): Promise<PqValidity> {
  const grants = bySeq(input.grants);
  const devices = new Map<string, PqDeviceFacts>(
    input.devices.map((device) => [lower(device.device_key), device])
  );
  const none = (
    reason: PqGrantProblem,
    enrolmentProblem: PqEnrolmentCheck | null
  ): PqValidity => ({
    enrolmentId: null,
    enrolmentProblem,
    grants: grants.map((grant) => ({ grant, valid: false, reason })),
    keys: new Map(),
    latestValidGrants: new Map(),
    approved: new Set(),
  });
  if (input.enrolment === null) {
    return none("no-enrolment", null);
  }
  const checked = checkEnrolment(input.profileId, input.enrolment);
  if ("problem" in checked) {
    return none("enrolment", checked.problem);
  }
  const rootHash = lower(input.enrolment.root_key_hash);
  const controlHash = lower(input.enrolment.control_key_hash);
  const walk: Walk = {
    profileId: input.profileId,
    enrolmentId: checked.id,
    devices,
    keys: new Map([
      [rootHash, { keyHash: rootHash, role: "root", deviceKey: null }],
      [controlHash, { keyHash: controlHash, role: "control", deviceKey: null }],
    ]),
    announced: announcedKeys(devices, input.verifyAnnouncement),
    verify: input.verify,
    cache: input.cache ?? sharedCache,
  };
  const verdicts: PqGrantVerdict[] = [];
  const latestValidGrants = new Map<string, ApiE2eePqGrant>();
  for (const grant of grants) {
    const grantCheck = await checkGrant(walk, grant);
    let reason: PqGrantProblem | null;
    if ("problem" in grantCheck) {
      reason = grantCheck.problem;
    } else {
      reason = (await verifySignature(walk, grant, grantCheck.id))
        ? null
        : "bad-signature";
    }
    if (reason === null) {
      bindApprovalKey(walk, grant);
      latestValidGrants.set(lower(grant.device_key), grant);
    }
    verdicts.push({ grant, valid: reason === null, reason });
  }
  const approved = new Set<string>();
  for (const [deviceKey, grant] of latestValidGrants) {
    if (isApprovedAt(grant, devices.get(deviceKey), input.nowMs)) {
      approved.add(deviceKey);
    }
  }
  return {
    enrolmentId: checked.id,
    enrolmentProblem: null,
    grants: verdicts,
    keys: walk.keys,
    latestValidGrants,
    approved,
  };
}

// ---------------------------------------------------------------------------
// Enrolment signature (contract 2.1)
// ---------------------------------------------------------------------------

export interface VerifyEnrolmentOptions {
  /**
   * EIP-1271 on Ethereum mainnet, as for device grants (grant.ts): true when
   * the wallet contract returns the magic value for (wallet, id, signature).
   * Absent, or throwing: the signature cannot be checked here.
   */
  readonly verifyContractSignature?:
    | ((wallet: string, hash: string, signature: string) => Promise<boolean>)
    | undefined;
  /** When set, the enrolment must be this profile's. */
  readonly expectedProfileId?: string | undefined;
}

/** The EOA a 65-byte signature recovers to, lowercase, or null. */
async function recoverEoa(
  typedData: ReturnType<typeof buildEnrolmentTypedData>,
  signature: string
): Promise<string | null> {
  if (!isHex(signature, 65)) {
    return null;
  }
  try {
    const signer = await recoverTypedDataAddress({
      ...typedData,
      signature: signature as `0x${string}`,
    });
    return lower(signer);
  } catch {
    return null;
  }
}

/** The contract verifier's answer; null without one or when it throws. */
async function verifyContract(
  options: VerifyEnrolmentOptions,
  wallet: string,
  id: string,
  signature: string
): Promise<boolean | null> {
  if (!options.verifyContractSignature) {
    return null;
  }
  try {
    return await options.verifyContractSignature(wallet, id, signature);
  } catch {
    return null;
  }
}

const failed = (reason: string): GrantVerification => ({
  ok: false,
  verified: false,
  via: null,
  reason,
});

/**
 * Whether the enrolment's wallet signed it. An EOA signature recovers to
 * the wallet (verified, "eoa"); otherwise the contract verifier decides
 * (verified, "eip1271"). Without a verifier the enrolment is acceptable
 * only on the server's `verified_via: "eip1271"` and is never reported as
 * verified ("server"), the documented residual of device grants.
 */
export async function verifyEnrolmentSignature(
  enrolment: ApiE2eePqEnrolment,
  options: VerifyEnrolmentOptions = {}
): Promise<GrantVerification> {
  if (
    options.expectedProfileId !== undefined &&
    enrolment.profile_id !== options.expectedProfileId
  ) {
    return failed("profile-mismatch");
  }
  const fields = enrolmentFieldsOf(enrolment);
  const problem = checkEnrolmentFields(fields, enrolment.device_keys);
  if (problem !== null) {
    return failed(problem);
  }
  let typedData: ReturnType<typeof buildEnrolmentTypedData>;
  try {
    typedData = buildEnrolmentTypedData(fields);
  } catch {
    return failed("malformed");
  }
  const id = hashTypedData(typedData);
  if (id !== lower(enrolment.id)) {
    return failed("enrolment-id-mismatch");
  }
  const wallet = lower(enrolment.wallet);
  const signature = lower(enrolment.wallet_signature);
  if ((await recoverEoa(typedData, signature)) === wallet) {
    return { ok: true, verified: true, via: "eoa", reason: null };
  }
  const contract = await verifyContract(options, wallet, id, signature);
  if (contract === true) {
    return { ok: true, verified: true, via: "eip1271", reason: null };
  }
  if (contract === null && enrolment.verified_via === "eip1271") {
    return { ok: true, verified: false, via: "server", reason: null };
  }
  return failed("bad-signature");
}
