/**
 * Records of post-quantum device approval for encrypted chats (D258(b),
 * contract v1.1 sections 0 to 2): the wallet-signed `PqEnrolment`, the
 * `KeyGrant` v3 an approval key or the root key signs with SLH-DSA-SHAKE-128s,
 * the approval-key announcement a device signs with its Ed25519 key, and the
 * 12-character approval code a new device shows.
 *
 * Field objects use the API's snake_case names (`ApiE2eePqEnrolmentFields`,
 * `ApiE2eePqGrantFields`), so request bodies, stored records and the shared
 * vectors feed these helpers directly. Hex is lowercase and `0x`-prefixed.
 */
import {
  bytesToHex,
  encodeAbiParameters,
  getAddress,
  hashTypedData,
  isAddress,
  keccak256,
} from "viem";
import type {
  ApiE2eePqEnrolment,
  ApiE2eePqEnrolmentFields,
  ApiE2eePqGrant,
  ApiE2eePqGrantFields,
  ApiE2eePqGrantRequest,
} from "../api-types";
import { toBase32, normalizeRecoveryCode } from "../backup/recovery-code";
import {
  bytesToBase64,
  concatBytes,
  hexToBytes,
  isHex,
  randomHex,
} from "../bytes";
import { sortDeviceKeys, TAG } from "../digests";
import { E2EE_SALT, isCanonicalSuiteSet } from "../grant-core";
import type { PqCallOptions, PqSigner } from "./signer";

type Hex = `0x${string}`;

/** `0x` + 64 zeros: no approval key, or no previous root. */
export const ZERO32: Hex = `0x${"0".repeat(64)}`;
/** SLH-DSA-SHAKE-128s (P67 section 5). */
export const PQ_KEY_TYPE = 8;
const KEY_GRANT_VERSION = 3;
const PQ_PUBLIC_KEY_BYTES = 32;
export const PQ_SIGNATURE_BYTES = 7856;
/** A key's seed: SK.seed, SK.prf and PK.seed, 16 bytes each. */
export const PQ_SEED_BYTES = 48;
const RECOVERY_SECRET_BYTES = 32;
/** A grant runs 180 days from its minute. */
const PQ_GRANT_LIFETIME_SECONDS = 15_552_000;
const PQ_GRANT_MAX_LIFETIME_SECONDS = 181 * 86_400;
/** How far `issuedAt` may run ahead of the verifier's clock. */
const PQ_ISSUED_AT_MAX_AHEAD_SECONDS = 600;
/** A device re-signs its own grant in the last 14 days (client, F7). */
export const PQ_RENEWAL_WINDOW_SECONDS = 14 * 86_400;
/** How many devices an enrolment's device set lists at most. */
export const PQ_MAX_ENROLMENT_DEVICES = 10;
/** FIPS 205 context string of every approval signature: empty. */
export const PQ_SIGNATURE_CONTEXT = new Uint8Array(0);

/** EIP-712 domain of both records: no chainId, no verifyingContract. */
export const PQ_DOMAIN = {
  name: "6529 Network",
  version: "1",
  salt: E2EE_SALT,
} as const;

export const PQ_STATEMENT =
  "Protect my 6529 encrypted chats with post-quantum keys. From now on a new device joins my chats only when one of my devices, or my recovery code, approves it.";

export const PQ_ENROLMENT_PRIMARY_TYPE = "PqEnrolment";

export const PQ_ENROLMENT_TYPES = {
  PqEnrolment: [
    { name: "statement", type: "string" },
    { name: "wallet", type: "address" },
    { name: "profile", type: "string" },
    { name: "keyType", type: "uint8" },
    { name: "rootKeyHash", type: "bytes32" },
    { name: "controlKeyHash", type: "bytes32" },
    { name: "previousRootKeyHash", type: "bytes32" },
    { name: "deviceSet", type: "bytes32" },
    { name: "nonce", type: "bytes32" },
    { name: "issuedAt", type: "uint64" },
  ],
} as const;

const KEY_GRANT_PRIMARY_TYPE = "KeyGrant";

export const KEY_GRANT_TYPES = {
  KeyGrant: [
    { name: "version", type: "uint8" },
    { name: "profile", type: "string" },
    { name: "enrolment", type: "bytes32" },
    { name: "deviceKey", type: "bytes32" },
    { name: "approvalKeyHash", type: "bytes32" },
    { name: "ciphersuites", type: "uint16[]" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
    { name: "signerKeyHash", type: "bytes32" },
  ],
} as const;

const DEVICE_SET_TAG = "6529.PqDeviceSet.v1";
const APPROVAL_KEY_TAG = "6529.PqApprovalKey.v1";
const APPROVAL_CODE_TAG = "6529.PqApprovalCode.v1";
const APPROVAL_CODE_CHARS = 12;
const APPROVAL_CODE_GROUP = 4;
const APPROVAL_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{12}$/u;
const MAX_UINT8 = 0xff;

const isBytes32 = (value: unknown): value is string =>
  typeof value === "string" && isHex(value.toLowerCase(), 32);

const isZero = (value: string): boolean => value.toLowerCase() === ZERO32;

function bytes32(value: string, field: string): Hex {
  const normalized = value.toLowerCase();
  if (!isHex(normalized, 32)) {
    throw new Error(`${field} is not 32 bytes`);
  }
  return normalized as Hex;
}

function wholeSeconds(value: number, field: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${field} is not a whole number of seconds`);
  }
  return BigInt(value);
}

/** `H(name, bytes32...)` of contract section 0, for bytes32 fields only. */
function pqDigest(name: string, ...values: readonly string[]): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, ...values.map(() => ({ type: "bytes32" }))],
      [TAG(name), ...values.map((value) => bytes32(value, "digest field"))]
    )
  );
}

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/** The 32 bytes of a `0x` hex public key (any case). */
function pqPublicKeyBytes(publicKey: string): Uint8Array {
  const normalized = publicKey.toLowerCase();
  if (!isHex(normalized, PQ_PUBLIC_KEY_BYTES)) {
    throw new Error("A post-quantum public key is 32 bytes");
  }
  return hexToBytes(normalized);
}

/** `keyHash(pk) = keccak256(pk)` of a 32-byte public key (bytes or hex). */
export function keyHash(publicKey: Uint8Array | string): Hex {
  const bytes =
    typeof publicKey === "string" ? pqPublicKeyBytes(publicKey) : publicKey;
  if (bytes.length !== PQ_PUBLIC_KEY_BYTES) {
    throw new Error("A post-quantum public key is 32 bytes");
  }
  return keccak256(bytes);
}

/** A public key in its carried form and its key hash. */
export interface PqPublicKey {
  readonly publicKey: Hex;
  readonly keyHash: Hex;
}

/** The public key and key hash of a 48-byte seed (root or approval key). */
export async function pqPublicKeyOf(
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  seed: Uint8Array,
  options: PqCallOptions = {}
): Promise<PqPublicKey> {
  const publicKey = await signer.publicKeyFromSeed(seed, options);
  return { publicKey: bytesToHex(publicKey), keyHash: keyHash(publicKey) };
}

/**
 * The root key's 48-byte seed from the 32-byte secret of a backup recovery
 * code: SHAKE256("6529 pq root v1" || secret), first 48 bytes (contract 1).
 * Never store it; wipe it when the approval is done.
 */
export async function rootSeedFromRecoverySecret(
  signer: Pick<PqSigner, "rootSeedFromRecoverySecret">,
  recoverySecret: Uint8Array
): Promise<Uint8Array> {
  if (recoverySecret.length !== RECOVERY_SECRET_BYTES) {
    throw new Error("A recovery secret is 32 bytes");
  }
  return await signer.rootSeedFromRecoverySecret(recoverySecret);
}

// ---------------------------------------------------------------------------
// PqEnrolment (contract 2.1)
// ---------------------------------------------------------------------------

/**
 * `H("6529.PqDeviceSet.v1", keccak256(the sorted device keys' bytes))`: the
 * keys lowercase, sorted, each as its 32 bytes, concatenated. A key listed
 * twice counts once.
 */
export function deviceSetHash(deviceKeys: readonly string[]): Hex {
  const keys = sortDeviceKeys(deviceKeys);
  return pqDigest(
    DEVICE_SET_TAG,
    keccak256(concatBytes(...keys.map((key) => hexToBytes(key))))
  );
}

interface PqEnrolmentDraft {
  readonly wallet: string;
  readonly profile: string;
  readonly rootKeyHash: string;
  /** The enrolling device's approval key hash. */
  readonly controlKeyHash: string;
  /** The device set the person confirmed; it includes the enrolling device. */
  readonly deviceKeys: readonly string[];
  readonly issuedAtSeconds: number;
  /** 32 bytes; random when absent. */
  readonly nonce?: string;
}

/**
 * The fields to sign and the device keys to send beside them (sorted,
 * lowercase). A first enrolment: no previous root.
 */
export function buildEnrolmentFields(draft: PqEnrolmentDraft): {
  readonly fields: ApiE2eePqEnrolmentFields;
  readonly deviceKeys: string[];
} {
  const deviceKeys = sortDeviceKeys(draft.deviceKeys);
  return {
    fields: {
      wallet: draft.wallet.toLowerCase(),
      profile: draft.profile,
      key_type: PQ_KEY_TYPE,
      root_key_hash: bytes32(draft.rootKeyHash, "rootKeyHash"),
      control_key_hash: bytes32(draft.controlKeyHash, "controlKeyHash"),
      previous_root_key_hash: ZERO32,
      device_set: deviceSetHash(deviceKeys),
      nonce: bytes32(draft.nonce ?? randomHex(32), "nonce"),
      issued_at: draft.issuedAtSeconds,
    },
    deviceKeys,
  };
}

/** The signed fields of a stored enrolment. */
export const enrolmentFieldsOf = (
  enrolment: ApiE2eePqEnrolment
): ApiE2eePqEnrolmentFields => ({
  wallet: enrolment.wallet,
  profile: enrolment.profile_id,
  key_type: enrolment.key_type,
  root_key_hash: enrolment.root_key_hash,
  control_key_hash: enrolment.control_key_hash,
  previous_root_key_hash: enrolment.previous_root_key_hash,
  device_set: enrolment.device_set,
  nonce: enrolment.nonce,
  issued_at: enrolment.issued_at,
});

/** The EIP-712 typed data the wallet signs (`eth_signTypedData_v4`). */
export function buildEnrolmentTypedData(fields: ApiE2eePqEnrolmentFields) {
  if (!isAddress(fields.wallet, { strict: false })) {
    throw new Error("Enrolment wallet is not an address");
  }
  if (
    !Number.isInteger(fields.key_type) ||
    fields.key_type < 0 ||
    fields.key_type > MAX_UINT8
  ) {
    throw new Error("Enrolment key type is not a uint8");
  }
  return {
    domain: PQ_DOMAIN,
    types: PQ_ENROLMENT_TYPES,
    primaryType: PQ_ENROLMENT_PRIMARY_TYPE,
    message: {
      statement: PQ_STATEMENT,
      wallet: getAddress(fields.wallet),
      profile: fields.profile,
      keyType: fields.key_type,
      rootKeyHash: bytes32(fields.root_key_hash, "rootKeyHash"),
      controlKeyHash: bytes32(fields.control_key_hash, "controlKeyHash"),
      previousRootKeyHash: bytes32(
        fields.previous_root_key_hash,
        "previousRootKeyHash"
      ),
      deviceSet: bytes32(fields.device_set, "deviceSet"),
      nonce: bytes32(fields.nonce, "nonce"),
      issuedAt: wholeSeconds(fields.issued_at, "issuedAt"),
    },
  } as const;
}

/** The enrolment id: its EIP-712 digest under `PQ_DOMAIN`, lowercase. */
export const enrolmentId = (fields: ApiE2eePqEnrolmentFields): Hex =>
  hashTypedData(buildEnrolmentTypedData(fields));

export type PqEnrolmentProblem =
  | "wallet"
  | "profile"
  | "key-type"
  | "root-key-hash"
  | "control-key-hash"
  | "same-keys"
  | "previous-root"
  | "nonce"
  | "issued-at"
  | "device-keys"
  | "device-set";

/**
 * The checks of contract 2.1 both sides make on an enrolment's fields and
 * its device keys: key type 8, two different nonzero key hashes, no previous
 * root (v1), a 32-byte nonce, 1 to 10 distinct device keys that hash to
 * `device_set`. The server's own checks (the wallet is the caller's, the
 * issue window, the devices are active, the nonce is fresh) are not here.
 */
export function checkEnrolmentFields(
  fields: ApiE2eePqEnrolmentFields,
  deviceKeys: readonly string[]
): PqEnrolmentProblem | null {
  if (!isAddress(fields.wallet, { strict: false })) return "wallet";
  if (typeof fields.profile !== "string" || fields.profile === "") {
    return "profile";
  }
  if (fields.key_type !== PQ_KEY_TYPE) return "key-type";
  if (!isBytes32(fields.root_key_hash) || isZero(fields.root_key_hash)) {
    return "root-key-hash";
  }
  if (!isBytes32(fields.control_key_hash) || isZero(fields.control_key_hash)) {
    return "control-key-hash";
  }
  if (
    fields.root_key_hash.toLowerCase() === fields.control_key_hash.toLowerCase()
  ) {
    return "same-keys";
  }
  if (
    !isBytes32(fields.previous_root_key_hash) ||
    !isZero(fields.previous_root_key_hash)
  ) {
    return "previous-root";
  }
  if (!isBytes32(fields.nonce)) return "nonce";
  if (!Number.isSafeInteger(fields.issued_at) || fields.issued_at < 0) {
    return "issued-at";
  }
  const keys = deviceKeys.map((key) => key.toLowerCase());
  if (
    keys.length < 1 ||
    keys.length > PQ_MAX_ENROLMENT_DEVICES ||
    !keys.every((key) => isHex(key, 32)) ||
    new Set(keys).size !== keys.length
  ) {
    return "device-keys";
  }
  if (
    !isBytes32(fields.device_set) ||
    deviceSetHash(keys) !== fields.device_set.toLowerCase()
  ) {
    return "device-set";
  }
  return null;
}

// ---------------------------------------------------------------------------
// KeyGrant v3 (contract 2.2)
// ---------------------------------------------------------------------------

/** expiresAt = floor(issuedAt / 60) * 60 + 180 days, minute aligned. */
export const grantExpiresAt = (issuedAtSeconds: number): number =>
  Math.floor(issuedAtSeconds / 60) * 60 + PQ_GRANT_LIFETIME_SECONDS;

interface KeyGrantDraft {
  readonly profile: string;
  readonly enrolment: string;
  readonly deviceKey: string;
  /** The device's announced approval key hash, or ZERO32. */
  readonly approvalKeyHash: string;
  /** The device's registered wallet-grant suites. */
  readonly ciphersuites: readonly number[];
  readonly issuedAtSeconds: number;
  readonly signerKeyHash: string;
}

/** A new v3 grant's fields: 180 days from its minute. */
export const buildKeyGrantFields = (
  draft: KeyGrantDraft
): ApiE2eePqGrantFields => ({
  version: KEY_GRANT_VERSION,
  profile: draft.profile,
  enrolment: bytes32(draft.enrolment, "enrolment"),
  device_key: bytes32(draft.deviceKey, "deviceKey"),
  approval_key_hash: bytes32(draft.approvalKeyHash, "approvalKeyHash"),
  ciphersuites: [...draft.ciphersuites],
  issued_at: draft.issuedAtSeconds,
  expires_at: grantExpiresAt(draft.issuedAtSeconds),
  signer_key_hash: bytes32(draft.signerKeyHash, "signerKeyHash"),
});

/** The signed fields of a stored grant (stored grants are all v3). */
export const keyGrantFieldsOf = (
  grant: ApiE2eePqGrant
): ApiE2eePqGrantFields => ({
  version: KEY_GRANT_VERSION,
  profile: grant.profile_id,
  enrolment: grant.enrolment_id,
  device_key: grant.device_key,
  approval_key_hash: grant.approval_key_hash,
  ciphersuites: grant.ciphersuites,
  issued_at: grant.issued_at,
  expires_at: grant.expires_at,
  signer_key_hash: grant.signer_key_hash,
});

/** The EIP-712 typed data whose digest the SLH-DSA key signs. */
export function buildKeyGrantTypedData(fields: ApiE2eePqGrantFields) {
  const version: number = fields.version;
  if (!Number.isInteger(version) || version < 0 || version > MAX_UINT8) {
    throw new Error("Grant version is not a uint8");
  }
  if (!Array.isArray(fields.ciphersuites)) {
    throw new Error("Grant ciphersuites are not a list");
  }
  return {
    domain: PQ_DOMAIN,
    types: KEY_GRANT_TYPES,
    primaryType: KEY_GRANT_PRIMARY_TYPE,
    message: {
      version,
      profile: fields.profile,
      enrolment: bytes32(fields.enrolment, "enrolment"),
      deviceKey: bytes32(fields.device_key, "deviceKey"),
      approvalKeyHash: bytes32(fields.approval_key_hash, "approvalKeyHash"),
      ciphersuites: [...fields.ciphersuites],
      issuedAt: wholeSeconds(fields.issued_at, "issuedAt"),
      expiresAt: wholeSeconds(fields.expires_at, "expiresAt"),
      signerKeyHash: bytes32(fields.signer_key_hash, "signerKeyHash"),
    },
  } as const;
}

/** The grant id: its EIP-712 digest under `PQ_DOMAIN`, the signed message. */
export const keyGrantId = (fields: ApiE2eePqGrantFields): Hex =>
  hashTypedData(buildKeyGrantTypedData(fields));

export type PqGrantFieldProblem =
  | "version"
  | "profile"
  | "enrolment"
  | "device-key"
  | "approval-key-hash"
  | "signer-key-hash"
  | "ciphersuites"
  | "times"
  | "not-minute-aligned"
  | "too-long"
  | "issued-in-future";

/**
 * The field rules of contract sections 0 and 2.2 at `atMs` (for validity,
 * the grant's `created_at`): version 3, a canonical suite set, whole-second
 * times with `expiresAt` after `issuedAt`, minute aligned and at most 181
 * days later, and `issuedAt` at most 600 s past `atMs`. Expiry is not a
 * field rule: an approval ends with it (`isApprovedAt` in validity.ts).
 */
export function checkKeyGrantFields(
  fields: ApiE2eePqGrantFields,
  atMs: number
): PqGrantFieldProblem | null {
  // Server data: any other number, whatever the type says.
  const version: number = fields.version;
  if (version !== KEY_GRANT_VERSION) return "version";
  if (typeof fields.profile !== "string" || fields.profile === "") {
    return "profile";
  }
  if (!isBytes32(fields.enrolment)) return "enrolment";
  if (!isBytes32(fields.device_key)) return "device-key";
  if (!isBytes32(fields.approval_key_hash)) return "approval-key-hash";
  if (!isBytes32(fields.signer_key_hash)) return "signer-key-hash";
  if (!isCanonicalSuiteSet(fields.ciphersuites)) return "ciphersuites";
  const { issued_at: issuedAt, expires_at: expiresAt } = fields;
  if (
    !Number.isSafeInteger(issuedAt) ||
    !Number.isSafeInteger(expiresAt) ||
    issuedAt < 0 ||
    expiresAt <= issuedAt
  ) {
    return "times";
  }
  if (expiresAt % 60 !== 0) return "not-minute-aligned";
  if (expiresAt - issuedAt > PQ_GRANT_MAX_LIFETIME_SECONDS) return "too-long";
  if (issuedAt * 1000 > atMs + PQ_ISSUED_AT_MAX_AHEAD_SECONDS * 1000) {
    return "issued-in-future";
  }
  return null;
}

/**
 * Signs a grant with the key of `seed` (an approval key or the root key):
 * hedged pure SLH-DSA over the 32-byte grant id, empty context. Takes about
 * two seconds. `fields.signer_key_hash` must be this key's hash. A
 * `background` grant, its key generation and its signature, runs only in
 * the signing worker (signer.ts).
 */
export async function signKeyGrant(
  signer: Pick<PqSigner, "publicKeyFromSeed" | "sign">,
  seed: Uint8Array,
  fields: ApiE2eePqGrantFields,
  options: PqCallOptions = {}
): Promise<ApiE2eePqGrantRequest> {
  const { publicKey, keyHash: signerKeyHash } = await pqPublicKeyOf(
    signer,
    seed,
    options
  );
  if (signerKeyHash !== fields.signer_key_hash.toLowerCase()) {
    throw new Error("The grant names another signer key");
  }
  const id = keyGrantId(fields);
  const signature = await signer.sign(
    seed,
    hexToBytes(id),
    PQ_SIGNATURE_CONTEXT,
    options
  );
  return {
    grant: fields,
    signer_public_key: publicKey,
    signature: bytesToBase64(signature),
  };
}

// ---------------------------------------------------------------------------
// Approval-key announcement (contract 2.3) and approval code (2.4)
// ---------------------------------------------------------------------------

/**
 * `H("6529.PqApprovalKey.v1", deviceKey, approvalKeyHash)`: the digest the
 * device's Ed25519 key signs to announce its approval key.
 */
export const announcementDigest = (
  deviceKey: string,
  approvalKeyHash: string
): Hex => pqDigest(APPROVAL_KEY_TAG, deviceKey, approvalKeyHash);

/**
 * The code a new device shows, `XXXX-XXXX-XXXX`: the first 60 bits of
 * `H("6529.PqApprovalCode.v1", deviceKey, approvalKeyHash)` in Crockford
 * base32.
 */
export function approvalCode(
  deviceKey: string,
  approvalKeyHash: string
): string {
  const digest = pqDigest(APPROVAL_CODE_TAG, deviceKey, approvalKeyHash);
  const raw = toBase32(hexToBytes(digest).subarray(0, 8), APPROVAL_CODE_CHARS);
  const groups: string[] = [];
  for (let start = 0; start < raw.length; start += APPROVAL_CODE_GROUP) {
    groups.push(raw.slice(start, start + APPROVAL_CODE_GROUP));
  }
  return groups.join("-");
}

/**
 * A typed code as its 12 characters (uppercase; spaces and dashes removed;
 * I and L read as 1, O as 0), or null when that is not 12 code characters.
 */
export function normalizeApprovalCode(input: string): string | null {
  const normalized = normalizeRecoveryCode(input);
  return APPROVAL_CODE_PATTERN.test(normalized) ? normalized : null;
}

interface ApprovalCodeCandidate {
  readonly deviceKey: string;
  /** keyHash of the device's announced approval key (from the server). */
  readonly approvalKeyHash: string;
}

/**
 * The one pending device whose code is the typed one, or null when the code
 * is malformed or matches no device or more than one (contract 2.4).
 */
export function matchApprovalCode<T extends ApprovalCodeCandidate>(
  input: string,
  candidates: readonly T[]
): T | null {
  const typed = normalizeApprovalCode(input);
  if (typed === null) {
    return null;
  }
  const matches = candidates.filter(
    (candidate) =>
      normalizeApprovalCode(
        approvalCode(candidate.deviceKey, candidate.approvalKeyHash)
      ) === typed
  );
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
