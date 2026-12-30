"use strict";

/**
 * In-memory E2EE delivery service implementing every contract 4.2 endpoint
 * with the server-side checks of sections 2.2, 2.4, 3.2, 4.2 and 7.1.
 *
 * Dependency-light (node built-ins + viem) so Jest tests and the Playwright
 * sandbox server can both mount it.
 *
 *   const ds = createFakeDeliveryService({ now });
 *   await ds.handle("GET", "e2ee/me", { profileId: "p1" });
 *   const api = createFakeApiClient(ds, "p1"); // E2eeApiClient for Jest
 *
 * Post-quantum device approval (D258(b), contract v1.1 sections 2-4, 6, 7)
 * is simplified here:
 * - SLH-DSA signatures are checked only through `options.pqVerify`
 *   (`setPqVerify`), e.g. `slhDsaVerifierOf(new PqSigner(...))`; without
 *   one a grant's signature is only checked for its length (7,856 bytes).
 * - Enrolment wallet signatures: EOA recovery only (no EIP-1271), and the
 *   wallet must be one `setWallets` allows when a list is set (no
 *   consolidation lookup).
 * - Validity is kept incrementally: only valid grants are stored, so K and
 *   each device's latest grant are updated as grants arrive instead of
 *   re-running section 3 over the whole list.
 * - Errors carry the backend's codes and reasons (e2ee-errors.ts,
 *   e2ee-pq.service.ts): 400 E2EE_BAD_PQ_ENROLMENT and 400
 *   E2EE_BAD_PQ_GRANT with a `reason`; 409 E2EE_PQ_CONFLICT with reason
 *   `approval_key_announced` (another key announced), `enrolled` (a second
 *   enrolment while resets are off) or `reset_blocked` (a reset while a
 *   device approved under the current enrolment was seen in the last 7
 *   days). A repeated enrolment or grant with the same id returns the stored
 *   one. Resets are off unless `setPqWalletReset(true)`.
 * - The cutoff (`options.pqCutoffAt`, `setPqCutoff(ms | null)`): from then
 *   on claims leave out every device not approved under its profile's
 *   current enrolment, and commits refuse such a device in `roster_add`
 *   (400 E2EE_BAD_REQUEST, as the backend); roster repair and eligibility
 *   counts are unchanged. Enrolled profiles require approval immediately.
 *   A claimer also needs pq_aware to see a reset profile's devices.
 * - E2EE_PQ_CHANGED { profile_id } goes to the profile and the profiles
 *   sharing a roster with its active devices, on enrolments, grants and
 *   approval-key announcements.
 * - `options.pqEnabled: false` (`setPqEnabled`) is a server from before
 *   device approval: GET e2ee/me has no pq fields, the pq routes answer 404
 *   and claims and roster adds ignore approvals.
 * - `options.strictClaimFields` (`setStrictClaimFields`) refuses a claim
 *   body with a field the server does not know (400 E2EE_BAD_REQUEST), as
 *   the backend's Joi schema does: `pq_aware` is known only while
 *   `pqEnabled`, so with both a server from before device approval refuses
 *   it.
 */

const crypto = require("node:crypto");
const {
  encodeAbiParameters,
  getAddress,
  hashMessage,
  hashTypedData,
  keccak256,
  recoverMessageAddress,
  recoverTypedDataAddress,
  toBytes,
} = require("viem");

const ENTRY_BUCKETS = [
  2048, 8192, 32768, 131072, 262144, 524288, 1048576, 2097152,
];
const MESSAGE_BUCKETS = [512, 1024, 4096, 16384, 65536];
const MAX_DEVICES = 10;
const MAX_ONE_TIME = 100;
const MAX_KEY_PACKAGE_BYTES = 4096;
const MAX_WELCOME_BYTES = 3.5 * 1024 * 1024;
/**
 * MLS suites (D172; mirrors the backend's e2ee-suite-policy): v1 grants name
 * 0x004F, grant v2 signs a set. A request that names no suite means 0x004F.
 */
const E2EE_CIPHERSUITE = 0x004f;
const E2EE_ACCEPTED_SUITES = new Set([0x004f, 0x004e]);
const E2EE_GRANT_MAX_SUITES = 4;
const MAX_CHUNK_BYTES = 1024 * 1024;
const MAX_BLOB_BYTES = 25 * 1024 * 1024;
const MAX_PROPOSALS_PER_EPOCH = 64;
const REVOKED_VISIBLE_MS = 90 * 86_400_000;
const GRANT_MAX_LIFETIME_S = 181 * 86_400;
const ZERO32 = `0x${"0".repeat(64)}`;

const E2EE_SALT = keccak256(toBytes("6529 Network pre-genesis interim 1"));
const GRANT_DOMAIN = {
  name: "6529 Encrypted Messages",
  version: "1",
  salt: E2EE_SALT,
};
const GRANT_TYPES = {
  MlsDeviceGrant: [
    { name: "statement", type: "string" },
    { name: "wallet", type: "address" },
    { name: "deviceKey", type: "bytes32" },
    { name: "ciphersuite", type: "uint16" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
    { name: "origin", type: "string" },
  ],
};
// Grant v2 (D172): domain version "2" and a suite set.
const GRANT_DOMAIN_V2 = { ...GRANT_DOMAIN, version: "2" };
const GRANT_TYPES_V2 = {
  MlsDeviceGrant: [
    { name: "statement", type: "string" },
    { name: "wallet", type: "address" },
    { name: "deviceKey", type: "bytes32" },
    { name: "ciphersuites", type: "uint16[]" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
    { name: "origin", type: "string" },
  ],
};

/** 1 to 4 code points, strictly ascending. */
const isCanonicalSuites = (suites) =>
  Array.isArray(suites) &&
  suites.length >= 1 &&
  suites.length <= E2EE_GRANT_MAX_SUITES &&
  suites.every(
    (suite, index) =>
      Number.isInteger(suite) &&
      suite >= 1 &&
      suite <= 0xffff &&
      (index === 0 || suite > suites[index - 1])
  );

/**
 * The suites the server accepts (backend e2eeAcceptedSuites): both while the
 * transition window is open, then 0x004E only (D172).
 */
function acceptedSuites(windowOpen) {
  return windowOpen
    ? E2EE_ACCEPTED_SUITES
    : new Set([...E2EE_ACCEPTED_SUITES].filter((s) => s !== E2EE_CIPHERSUITE));
}

/**
 * What is wrong with a grant's suite terms, or null (the backend's
 * findE2eeGrantSuiteProblem plus the transition window).
 */
function grantSuiteProblem(grant, v1Accepted) {
  if (grant.version === 2) {
    const accepted = acceptedSuites(v1Accepted);
    if (
      !isCanonicalSuites(grant.ciphersuites) ||
      !grant.ciphersuites.some((suite) => accepted.has(suite))
    ) {
      return "ciphersuites";
    }
    return grant.ciphersuite === grant.ciphersuites[0] ? null : "ciphersuite";
  }
  if (grant.version !== undefined && grant.version !== 1) {
    return "version";
  }
  if (grant.ciphersuite !== E2EE_CIPHERSUITE) {
    return "ciphersuite";
  }
  return v1Accepted ? null : "grant_version";
}

/** The suite of an MLS 1.0 KeyPackage (bytes 0-1: version, 2-3: suite). */
function keyPackageSuite(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0 || bytes[1] !== 1) {
    return null;
  }
  return (bytes[2] << 8) | bytes[3];
}

// ---------------------------------------------------------------------------
// Encodings (independent of lib/e2ee so the two implementations cross-check)
// ---------------------------------------------------------------------------

const isHex = (value, bytes) =>
  typeof value === "string" &&
  /^0x[0-9a-f]*$/.test(value) &&
  (bytes === undefined
    ? value.length % 2 === 0
    : value.length === 2 + bytes * 2);

const lower = (value) =>
  typeof value === "string" ? value.toLowerCase() : value;
const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const unb64 = (value) => new Uint8Array(Buffer.from(value, "base64"));
const hexBytes = (hex) => Buffer.from(hex.slice(2), "hex");
const tag = (name) => keccak256(toBytes(name));

function H(name, fields) {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, ...fields.map(([type]) => ({ type }))],
      [tag(name), ...fields.map(([, value]) => value)]
    )
  );
}

const entryDigest = (
  g,
  epoch,
  kind,
  entryHash,
  commitment,
  nextKey,
  paddedLen
) =>
  H("6529.MlsEntry.v1", [
    ["bytes32", g],
    ["uint32", epoch],
    ["uint8", kind === "commit" ? 1 : 2],
    ["bytes32", entryHash],
    ["bytes32", commitment],
    ["bytes32", nextKey],
    ["uint32", paddedLen],
  ]);

const revokeDigest = (target, revoker, revokedAt) =>
  H("6529.MlsDeviceRevoke.v1", [
    ["bytes32", target],
    ["bytes32", revoker],
    ["uint64", BigInt(revokedAt)],
  ]);

const messageDigest = (g, epoch, body) =>
  H("6529.MlsMessageSig.v1", [
    ["bytes32", g],
    ["uint32", epoch],
    ["bytes32", keccak256(body)],
  ]);

function rosterDigest(g, epoch, deviceKeys) {
  // Byte order of the 32-byte keys equals code-unit order of lowercase hex.
  const sorted = [...deviceKeys]
    .map(lower)
    .sort((a, b) => (a < b ? -1 : Number(a > b)));
  const concat = Buffer.concat(sorted.map((key) => hexBytes(key)));
  return H("6529.MlsRoster.v1", [
    ["bytes32", g],
    ["uint32", epoch],
    ["bytes32", keccak256(new Uint8Array(concat))],
  ]);
}

/** Ed25519 over 32 raw digest bytes, with a JWK OKP public key. */
function verifyEd25519(publicKeyHex, digestHex, signatureHex) {
  if (!isHex(lower(publicKeyHex), 32) || !isHex(lower(signatureHex), 64)) {
    return false;
  }
  try {
    const key = crypto.createPublicKey({
      key: {
        kty: "OKP",
        crv: "Ed25519",
        x: hexBytes(lower(publicKeyHex)).toString("base64url"),
      },
      format: "jwk",
    });
    return crypto.verify(
      null,
      hexBytes(digestHex),
      key,
      hexBytes(lower(signatureHex))
    );
  } catch {
    return false;
  }
}

const pad2 = (value) => String(value).padStart(2, "0");

function grantStatement(deviceKey, expiresAt) {
  const date = new Date(expiresAt * 1000);
  const stamp =
    `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ` +
    `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
  const body = deviceKey.slice(2);
  return (
    `Let this device send and read end-to-end encrypted messages as you until ${stamp} UTC ` +
    `(device key ${body.slice(0, 8)}...${body.slice(-8)}). 6529 cannot read these messages. ` +
    "This signature cannot move funds, change your handle or act as an admin, and it does not " +
    "create a blockchain transaction or cost gas."
  );
}

function grantTypedData(grant) {
  const v2 = grant.version === 2;
  return {
    domain: v2 ? GRANT_DOMAIN_V2 : GRANT_DOMAIN,
    types: v2 ? GRANT_TYPES_V2 : GRANT_TYPES,
    primaryType: "MlsDeviceGrant",
    message: {
      statement: grantStatement(lower(grant.device_key), grant.expires_at),
      wallet: getAddress(grant.wallet),
      deviceKey: lower(grant.device_key),
      ...(v2
        ? { ciphersuites: grant.ciphersuites }
        : { ciphersuite: grant.ciphersuite }),
      issuedAt: BigInt(grant.issued_at),
      expiresAt: BigInt(grant.expires_at),
      origin: grant.origin,
    },
  };
}

// ---------------------------------------------------------------------------
// Post-quantum device approval records (D258(b), contract v1.1 sections 0-2)
// ---------------------------------------------------------------------------

const PQ_DOMAIN = { name: "6529 Network", version: "1", salt: E2EE_SALT };
const PQ_STATEMENT =
  "Protect my 6529 encrypted chats with post-quantum keys. From now on a new device joins my chats only when one of my devices, or my recovery code, approves it.";
const PQ_KEY_TYPE = 8;
const PQ_SIGNATURE_BYTES = 7856;
const PQ_ENROLMENT_WINDOW_MS = 24 * 3_600_000;
const PQ_AHEAD_MS = 600_000;
const PQ_MAX_ENROLMENT_DEVICES = 10;
const PQ_RESET_QUIET_MS = 7 * 86_400_000;
const PQ_ENROLMENT_TYPES = {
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
};
const KEY_GRANT_TYPES = {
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
};

function pqEnrolmentTypedData(fields) {
  return {
    domain: PQ_DOMAIN,
    types: PQ_ENROLMENT_TYPES,
    primaryType: "PqEnrolment",
    message: {
      statement: PQ_STATEMENT,
      wallet: getAddress(fields.wallet),
      profile: fields.profile,
      keyType: fields.key_type,
      rootKeyHash: lower(fields.root_key_hash),
      controlKeyHash: lower(fields.control_key_hash),
      previousRootKeyHash: lower(fields.previous_root_key_hash),
      deviceSet: lower(fields.device_set),
      nonce: lower(fields.nonce),
      issuedAt: BigInt(fields.issued_at),
    },
  };
}

function keyGrantTypedData(fields) {
  return {
    domain: PQ_DOMAIN,
    types: KEY_GRANT_TYPES,
    primaryType: "KeyGrant",
    message: {
      version: fields.version,
      profile: fields.profile,
      enrolment: lower(fields.enrolment),
      deviceKey: lower(fields.device_key),
      approvalKeyHash: lower(fields.approval_key_hash),
      ciphersuites: fields.ciphersuites,
      issuedAt: BigInt(fields.issued_at),
      expiresAt: BigInt(fields.expires_at),
      signerKeyHash: lower(fields.signer_key_hash),
    },
  };
}

const pqKeyHash = (publicKeyHex) =>
  keccak256(new Uint8Array(hexBytes(lower(publicKeyHex))));

function pqDeviceSet(deviceKeys) {
  const sorted = [...new Set(deviceKeys.map(lower))].sort((a, b) =>
    a < b ? -1 : Number(a > b)
  );
  const concat = Buffer.concat(sorted.map((key) => hexBytes(key)));
  return H("6529.PqDeviceSet.v1", [
    ["bytes32", keccak256(new Uint8Array(concat))],
  ]);
}

const pqAnnouncementDigest = (deviceKey, approvalKeyHash) =>
  H("6529.PqApprovalKey.v1", [
    ["bytes32", deviceKey],
    ["bytes32", approvalKeyHash],
  ]);

// The pq routes, which a server from before device approval lacks.
const PQ_KEY_ROUTE = /^e2ee\/devices\/(0x[0-9a-f]+)\/pq-key$/;
const PQ_ENROLMENT_ROUTE = /^e2ee\/pq\/enrolments$/;
const PQ_GRANT_ROUTE = /^e2ee\/pq\/grants$/;
const PQ_PROFILE_ROUTE = /^e2ee\/profiles\/([^/]+)\/pq$/;
const PQ_ROUTES = new Set([
  PQ_KEY_ROUTE,
  PQ_ENROLMENT_ROUTE,
  /^e2ee\/pq\/first-enrolment(?:\/actions)?$/,
  PQ_GRANT_ROUTE,
  PQ_PROFILE_ROUTE,
]);

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(status, code, extra) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}

const fail = (status, code, extra) => {
  throw new HttpError(status, code, extra);
};

/** 400 E2EE_BAD_PQ_ENROLMENT with the rule it broke (backend badPqEnrolment). */
const badEnrolment = (reason) => fail(400, "E2EE_BAD_PQ_ENROLMENT", { reason });

/** 409 E2EE_PQ_CONFLICT (backend pqConflict). */
const pqConflict = (reason) => fail(409, "E2EE_PQ_CONFLICT", { reason });

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

function createFakeDeliveryService(options = {}) {
  const now = options.now || (() => Date.now());
  const s = {
    devices: new Map(),
    keyPackages: new Map(),
    groups: new Map(),
    welcomes: new Map(),
    deliveries: new Map(),
    blobs: new Map(),
    /** History backup generations by lowercase backup id. */
    backups: new Map(),
    reports: [],
    notifyLog: [],
    wakes: [],
    dmPolicy: new Map(),
    /** GROUP_MEMBERS policy: profileId -> { members: Set, allowFollowed }. */
    dmGroups: new Map(),
    follows: new Set(),
    blocks: new Set(),
    wallets: new Map(),
    // NC8: combined sign-in grants the login stored, by grant id.
    loginGrants: new Map(),
    subscribers: new Map(),
    faults: [],
    /**
     * The server's KeyPackage claim limits, off unless a test sets them:
     * { perProfile, perTargetDevice, windowMs } (fixed clock windows).
     */
    claimLimits: null,
    claimCounters: new Map(),
    tamper: null,
    requests: [],
    nextId: 1,
    attachmentsEnabled: options.attachmentsEnabled !== false,
    // D172 transition window: v1 grants are honoured while it is open.
    v1GrantsAccepted: options.v1GrantsAccepted !== false,
    // An API from before replace_one_time refuses the field (unknown key).
    replaceOneTime: options.replaceOneTime !== false,
    // D258(b): post-quantum device approval (see the header).
    pqEnabled: options.pqEnabled !== false,
    // The enrollment fixtures exercise an API whose opt-in window is open.
    pqEnrolmentEnabled: true,
    pqCutoffAt: options.pqCutoffAt ?? null,
    pqWalletReset: options.pqWalletReset === true,
    pqVerify: options.pqVerify || null,
    strictClaimFields: options.strictClaimFields === true,
    /** profileId -> current enrolment record. */
    pqEnrolments: new Map(),
    /** Active backup ids supplied by backup-aware integration tests. */
    pqActiveBackups: new Map(),
    /** profileId -> superseded enrolments, oldest first. */
    pqPrevious: new Map(),
    /** enrolment id -> its grants, seq ascending (all valid). */
    pqGrants: new Map(),
    /** enrolment id -> K: key hash -> { role, device }. */
    pqKeys: new Map(),
    /** device key -> the announcement's Ed25519 signature. */
    pqAnnouncements: new Map(),
    pqNonces: new Set(),
    pqNextSeq: 1,
  };

  const id = (prefix) => `${prefix}${s.nextId++}`;

  // -- events ---------------------------------------------------------------

  function emit(profileIds, type, data) {
    for (const profileId of new Set(profileIds)) {
      for (const listener of s.subscribers.get(profileId) || []) {
        const event = { type, data: structuredClone(data) };
        queueMicrotask(() => listener(event));
      }
    }
  }

  // -- devices ----------------------------------------------------------------

  const isActive = (device) =>
    device !== undefined &&
    device.revoked_at === null &&
    device.grant.expires_at * 1000 > now();

  const activeDevicesOf = (profileId) =>
    [...s.devices.values()].filter(
      (d) => d.profile_id === profileId && isActive(d)
    );

  /** Signed and accepted suites (no aliases), as e2eeDeviceSuites. */
  const deviceSuites = (device) => {
    if (device.grant.version === 2) {
      const accepted = acceptedSuites(s.v1GrantsAccepted);
      return device.grant.ciphersuites.filter((suite) => accepted.has(suite));
    }
    return s.v1GrantsAccepted && device.grant.ciphersuite === E2EE_CIPHERSUITE
      ? [E2EE_CIPHERSUITE]
      : [];
  };

  const canJoin = (device, suite) => deviceSuites(device).includes(suite);

  const joinableDevicesOf = (profileId, suite) =>
    activeDevicesOf(profileId).filter((d) => canJoin(d, suite));

  const newPool = () => ({ oneTime: [], lastResort: new Map() });

  function requireOwnDevice(profileId, deviceKey) {
    const device = s.devices.get(lower(deviceKey));
    if (!device || device.profile_id !== profileId || !isActive(device)) {
      fail(403, "E2EE_NOT_YOUR_DEVICE");
    }
    return device;
  }

  async function verifyGrant(profileId, grant, signature) {
    if (
      !grant ||
      !isHex(lower(grant.device_key), 32) ||
      !isHex(lower(grant.wallet), 20)
    ) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const lifetime = grant.expires_at - grant.issued_at;
    const aligned = grant.expires_at % 60 === 0;
    if (
      grantSuiteProblem(grant, s.v1GrantsAccepted) !== null ||
      lifetime <= 0 ||
      lifetime > GRANT_MAX_LIFETIME_S ||
      !aligned
    ) {
      fail(400, "E2EE_BAD_GRANT");
    }
    if (
      grant.expires_at * 1000 <= now() ||
      typeof grant.origin !== "string" ||
      grant.origin.length > 64
    ) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const allowed = s.wallets.get(profileId);
    if (allowed && !allowed.has(lower(grant.wallet))) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const typed = grantTypedData(grant);
    let signer = null;
    try {
      signer = await recoverTypedDataAddress({ ...typed, signature });
    } catch {
      signer = null;
    }
    if (!signer || lower(signer) !== lower(grant.wallet)) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    return hashTypedData(typed);
  }

  function rosterProfilesSharing(deviceKeys) {
    const keys = new Set(deviceKeys.map(lower));
    const profiles = new Set();
    for (const group of s.groups.values()) {
      const inGroup = [...group.roster.keys()].some((key) => keys.has(key));
      if (inGroup) {
        for (const entry of group.roster.values()) {
          profiles.add(entry.profile_id);
        }
      }
    }
    return [...profiles];
  }

  const MLS_RESOURCE =
    /^- urn:6529:mls-device-grant:v([12]):(\d+(?:\.\d+){0,3}):([0-9a-f]{64}):(\d+)$/m;

  /** NC8: the MLS terms of a stored combined sign-in grant. */
  async function verifyLoginGrant(profileId, grantId) {
    const stored = s.loginGrants.get(lower(grantId || ""));
    if (!stored || stored.revoked) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const match = MLS_RESOURCE.exec(stored.message);
    const issuedAt = /^Issued At: (.+)$/m.exec(stored.message);
    const domain = /^(?:https?:\/\/)?([^ ]+) wants you to sign in/.exec(
      stored.message
    );
    if (!match || !issuedAt || !domain) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const version = Number(match[1]);
    const suites = match[2].split(".").map(Number);
    const grant = {
      ...(version === 2 ? { version: 2, ciphersuites: suites } : {}),
      wallet: lower(stored.wallet),
      device_key: `0x${match[3]}`,
      ciphersuite: suites[0],
      issued_at: Math.floor(Date.parse(issuedAt[1]) / 1000),
      expires_at: Number(match[4]),
      origin: domain[1],
    };
    if (
      (version === 1 && suites.length !== 1) ||
      grantSuiteProblem(grant, s.v1GrantsAccepted) !== null ||
      grant.expires_at * 1000 <= now() ||
      hashMessage(stored.message) !== lower(grantId)
    ) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const allowed = s.wallets.get(profileId);
    if (allowed && !allowed.has(grant.wallet)) {
      fail(400, "E2EE_BAD_GRANT");
    }
    const signer = await recoverMessageAddress({
      message: stored.message,
      signature: stored.signature,
    }).catch(() => null);
    if (!signer || lower(signer) !== grant.wallet) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    return { grant, message: stored.message, signature: stored.signature };
  }

  async function registerLoginGrantDevice(profileId, body) {
    const verified = await verifyLoginGrant(profileId, body.grant_id);
    return storeDevice(profileId, {
      grant: verified.grant,
      grantId: lower(body.grant_id),
      signature: verified.signature,
      grantMessage: verified.message,
      label: body.label,
      platform: body.platform,
    });
  }

  async function registerDevice(profileId, body) {
    const grantId = await verifyGrant(
      profileId,
      body.grant,
      body.wallet_signature
    );
    return storeDevice(profileId, {
      grant: body.grant,
      grantId,
      signature: body.wallet_signature,
      grantMessage: null,
      label: body.label,
      platform: body.platform,
    });
  }

  function storeDevice(profileId, input) {
    const body = {
      grant: input.grant,
      label: input.label,
      platform: input.platform,
    };
    const key = lower(body.grant.device_key);
    const existing = s.devices.get(key);
    if (
      existing &&
      (existing.profile_id !== profileId || existing.revoked_at !== null)
    ) {
      fail(409, "E2EE_DEVICE_EXISTS");
    }
    if (!existing && activeDevicesOf(profileId).length >= MAX_DEVICES) {
      fail(409, "E2EE_DEVICE_LIMIT");
    }
    const label =
      String(body.label || "Device")
        .replace(/[^A-Za-z0-9 ._()-]/g, "")
        .slice(0, 48) || "Device";
    const device = {
      device_key: key,
      profile_id: profileId,
      grant: {
        ...body.grant,
        wallet: lower(body.grant.wallet),
        device_key: key,
      },
      grant_id: lower(input.grantId),
      wallet_signature: lower(input.signature),
      grant_message: input.grantMessage,
      verified_via: "eoa",
      label: existing?.label ?? label,
      platform: ["web", "desktop", "phone"].includes(body.platform)
        ? body.platform
        : "web",
      created_at: existing ? existing.created_at : now(),
      last_seen_at: now(),
      revoked_at: null,
      revocation: null,
      approval_public_key: existing?.approval_public_key ?? null,
      pq: existing?.pq ?? null,
    };
    s.devices.set(key, device);
    if (!s.keyPackages.has(key)) {
      s.keyPackages.set(key, newPool());
    }
    emit(
      [
        profileId,
        ...rosterProfilesSharing(
          activeDevicesOf(profileId).map((d) => d.device_key)
        ),
      ],
      "E2EE_DEVICE_ADDED",
      {
        profile_id: profileId,
        device_key: key,
      }
    );
    return device;
  }

  function revokeDevice(profileId, target, body) {
    const device = s.devices.get(target);
    if (!device) {
      fail(404, "E2EE_NOT_FOUND");
    }
    if (device.profile_id !== profileId) {
      fail(403, "E2EE_NOT_YOUR_DEVICE");
    }
    if (device.revoked_at !== null) {
      return device;
    }
    const revoker = lower(body.revoker_device_key);
    const revokerDevice = s.devices.get(revoker);
    if (
      revoker !== target &&
      (!isActive(revokerDevice) || revokerDevice.profile_id !== profileId)
    ) {
      fail(403, "E2EE_NOT_YOUR_DEVICE");
    }
    if (Math.abs(body.revoked_at * 1000 - now()) > 10 * 60_000) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    if (
      !verifyEd25519(
        revoker,
        revokeDigest(target, revoker, body.revoked_at),
        body.signature
      )
    ) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    // v1.2 (10.4): on an enrolled profile, only the device itself or an
    // approved device revokes an approved one; the backend refuses any other
    // with 403 E2EE_NOT_YOUR_DEVICE, reason revoker_not_approved.
    if (
      revoker !== target &&
      s.pqEnabled &&
      s.pqEnrolments.has(profileId) &&
      pqApproved(device) &&
      !pqApproved(revokerDevice)
    ) {
      fail(403, "E2EE_NOT_YOUR_DEVICE", { reason: "revoker_not_approved" });
    }
    endDevice(device, {
      revoker_device_key: revoker,
      revoked_at: body.revoked_at,
      signature: lower(body.signature),
    });
    return device;
  }

  /** Revokes a device: off every roster, no key packages, members told. */
  function endDevice(device, revocation) {
    const target = device.device_key;
    const profileId = device.profile_id;
    const sharing = rosterProfilesSharing([target]);
    // v1.2 (10.3): never before the profile's latest grant, so no stored
    // grant is signed by a key revoked before it.
    const latestGrant = pqGrantsOf(s.pqEnrolments.get(profileId)).reduce(
      (latest, grant) => Math.max(latest, grant.created_at),
      0
    );
    device.revoked_at = Math.max(now(), latestGrant + 1);
    device.revocation = revocation;
    for (const group of s.groups.values()) {
      if (group.roster.has(target)) {
        removeFromRoster(group, target, group.epoch);
      }
    }
    s.keyPackages.set(target, newPool());
    s.deliveries.delete(target);
    emit([profileId, ...sharing], "E2EE_DEVICE_REVOKED", {
      profile_id: profileId,
      device_key: target,
    });
  }

  // -- post-quantum device approval (D258(b)) --------------------------------

  const pqCutoffPassed = () =>
    s.pqEnabled && s.pqCutoffAt !== null && now() >= s.pqCutoffAt;

  const pqGrantsOf = (enrolment) =>
    enrolment ? s.pqGrants.get(enrolment.id) || [] : [];

  /** The device's latest grant under its profile's current enrolment. */
  function pqLatestGrant(device) {
    const grants = pqGrantsOf(s.pqEnrolments.get(device.profile_id));
    for (let index = grants.length - 1; index >= 0; index -= 1) {
      if (grants[index].device_key === device.device_key) {
        return grants[index];
      }
    }
    return null;
  }

  /** Contract 3: latest valid grant unexpired, device not revoked. */
  function pqApproved(device) {
    const grant = pqLatestGrant(device);
    return (
      grant !== null &&
      device.revoked_at === null &&
      grant.expires_at * 1000 > now()
    );
  }

  /** The `pq` summary every device listing carries (no signatures). */
  function refreshPqSummaries() {
    for (const device of s.devices.values()) {
      const grant = pqLatestGrant(device);
      device.pq = grant
        ? {
            grant_id: grant.id,
            approval_key_hash: grant.approval_key_hash,
            signer_key_hash: grant.signer_key_hash,
            issued_at: grant.issued_at,
            expires_at: grant.expires_at,
            approved: pqApproved(device),
          }
        : null;
    }
  }

  /** Contract 6: which devices a claim may hand out. */
  function pqClaimable(device, pqAware) {
    if (!s.pqEnabled) {
      return true;
    }
    const enrolment = s.pqEnrolments.get(device.profile_id) || null;
    const approved = enrolment !== null && pqApproved(device);
    if (enrolment === null) {
      return !pqCutoffPassed();
    }
    return approved && (pqAware || enrolment.reset_of === null);
  }

  /** Enrolled profiles require approval before the general cutoff too. */
  function checkPqRosterAdds(adds) {
    if (!s.pqEnabled) {
      return;
    }
    for (const key of adds) {
      const device = s.devices.get(key);
      if (!device || !pqClaimable(device, true)) {
        fail(400, "E2EE_BAD_REQUEST", {
          error: `Device ${key} has no post-quantum approval`,
        });
      }
    }
  }

  function emitPqChanged(profileId) {
    emit(
      [
        profileId,
        ...rosterProfilesSharing(
          activeDevicesOf(profileId).map((d) => d.device_key)
        ),
      ],
      "E2EE_PQ_CHANGED",
      { profile_id: profileId }
    );
  }

  /** POST e2ee/devices/{key}/pq-key (contract 2.3): write-once. */
  function announcePqKey(profileId, deviceKey, body) {
    const device = requireOwnDevice(profileId, deviceKey);
    const publicKey = lower(body.approval_public_key);
    if (!isHex(publicKey, 32)) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    const digest = pqAnnouncementDigest(
      device.device_key,
      pqKeyHash(publicKey)
    );
    if (!verifyEd25519(device.device_key, digest, body.signature)) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    if (device.approval_public_key !== null) {
      if (device.approval_public_key !== publicKey) {
        pqConflict("approval_key_announced");
      }
      return device;
    }
    device.approval_public_key = publicKey;
    s.pqAnnouncements.set(device.device_key, lower(body.signature));
    emitPqChanged(profileId);
    return device;
  }

  /** The backend's enrolment field rules (findE2eePqEnrolmentProblem). */
  function pqEnrolmentFieldProblem(
    fields,
    nowSeconds = Math.floor(now() / 1000)
  ) {
    const hex32 = (value) =>
      typeof value === "string" && /^0x[0-9a-f]{64}$/.test(value);
    if (!/^0x[0-9a-f]{40}$/.test(fields.wallet || "")) return "wallet_format";
    if (!fields.profile) return "profile";
    if (fields.key_type !== PQ_KEY_TYPE) return "key_type";
    const hashes = [
      fields.root_key_hash,
      fields.control_key_hash,
      fields.previous_root_key_hash,
      fields.device_set,
      fields.nonce,
    ];
    if (!hashes.every(hex32)) return "hash_format";
    if (!Number.isSafeInteger(fields.issued_at) || fields.issued_at <= 0) {
      return "time_format";
    }
    if (fields.root_key_hash === ZERO32 || fields.control_key_hash === ZERO32) {
      return "zero_key_hash";
    }
    if (fields.root_key_hash === fields.control_key_hash) return "same_keys";
    if (fields.previous_root_key_hash !== ZERO32) {
      return "previous_root_key_hash";
    }
    if (fields.nonce === ZERO32) return "nonce";
    if (fields.issued_at > nowSeconds + PQ_AHEAD_MS / 1000) {
      return "issued_in_future";
    }
    if (fields.issued_at < nowSeconds - PQ_ENROLMENT_WINDOW_MS / 1000) {
      return "issued_too_long_ago";
    }
    return null;
  }

  /** The backend's device set rule (findE2eePqDeviceSetProblem). */
  function pqDeviceSetProblem(fields, deviceKeys) {
    if (
      !Array.isArray(deviceKeys) ||
      deviceKeys.length < 1 ||
      deviceKeys.length > PQ_MAX_ENROLMENT_DEVICES ||
      !deviceKeys.every(
        (key) => typeof key === "string" && /^0x[0-9a-f]{64}$/.test(key)
      ) ||
      new Set(deviceKeys).size !== deviceKeys.length
    ) {
      return "device_keys";
    }
    return pqDeviceSet(deviceKeys) === fields.device_set ? null : "device_set";
  }

  /**
   * Section 2.1, in the backend's order: profile, device set, fields, the
   * wallet's EOA signature, the wallet belongs to the profile.
   */
  async function verifyPqEnrolment(profileId, body) {
    const fields = body.enrolment;
    if (!fields || fields.profile !== profileId) {
      badEnrolment("profile");
    }
    const setProblem = pqDeviceSetProblem(fields, body.device_keys);
    if (setProblem) badEnrolment(setProblem);
    const fieldProblem = pqEnrolmentFieldProblem(fields);
    if (fieldProblem) badEnrolment(fieldProblem);
    const signature = lower(body.wallet_signature);
    if (!/^0x([0-9a-f]{2})*$/.test(signature)) {
      badEnrolment("signature_format");
    }
    const typed = pqEnrolmentTypedData(fields);
    const signer = await recoverTypedDataAddress({
      ...typed,
      signature,
    }).catch(() => null);
    if (!signer || lower(signer) !== fields.wallet) {
      badEnrolment("signer_mismatch");
    }
    const allowed = s.wallets.get(profileId);
    if (allowed && !allowed.has(fields.wallet)) {
      badEnrolment("wallet_not_in_profile");
    }
    return { fields, signature, enrolmentId: lower(hashTypedData(typed)) };
  }

  /** Every listed key an active own device; one announced the control key. */
  function requirePqEnrolmentDevices(profileId, fields, deviceKeys) {
    const devices = deviceKeys.map((key) => s.devices.get(key));
    if (
      devices.some(
        (device) =>
          !device || device.profile_id !== profileId || !isActive(device)
      )
    ) {
      badEnrolment("device_not_active");
    }
    if (
      !devices.some(
        (device) =>
          device.approval_public_key !== null &&
          pqKeyHash(device.approval_public_key) === fields.control_key_hash
      )
    ) {
      badEnrolment("control_key_not_listed");
    }
  }

  /** Contract 4: a reset needs no approved device seen in the last 7 days. */
  function supersede(profileId, current) {
    if (!s.pqWalletReset) {
      pqConflict("enrolled");
    }
    const recent = activeDevicesOf(profileId).some(
      (device) =>
        pqApproved(device) &&
        (device.last_seen_at ?? device.created_at) >= now() - PQ_RESET_QUIET_MS
    );
    if (recent) {
      pqConflict("reset_blocked");
    }
    const previous = s.pqPrevious.get(profileId) || [];
    previous.push({
      id: current.id,
      root_key_hash: current.root_key_hash,
      created_at: current.created_at,
      superseded_at: now(),
    });
    s.pqPrevious.set(profileId, previous);
    return current.id;
  }

  /** POST e2ee/pq/enrolments (contract 2.1, 4). Idempotent on the id. */
  async function createPqEnrolment(profileId, body) {
    // An exact current retry is a read, even after the submission window.
    const current = s.pqEnrolments.get(profileId);
    const signed = body.enrolment;
    if (
      current &&
      signed?.profile === profileId &&
      current.wallet_signature === lower(body.wallet_signature) &&
      !pqDeviceSetProblem(signed, body.device_keys) &&
      !pqEnrolmentFieldProblem(signed, signed.issued_at) &&
      current.id === lower(hashTypedData(pqEnrolmentTypedData(signed)))
    ) {
      return current;
    }
    const { fields, signature, enrolmentId } = await verifyPqEnrolment(
      profileId,
      body
    );
    if (!options.legacyPqApi) {
      if (s.pqEnrolmentEnabled !== true) pqConflict("enrolment_disabled");
      if (s.pqEnrolments.has(profileId)) pqConflict("enrolled");
      pqConflict("first_enrolment_required");
    }
    return storePqEnrolment(profileId, body, {
      fields,
      signature,
      enrolmentId,
    });
  }

  function storePqEnrolment(
    profileId,
    body,
    { fields, signature, enrolmentId }
  ) {
    const existing = [...s.pqEnrolments.values()].find(
      (record) => record.id === enrolmentId
    );
    if (existing) {
      return existing;
    }
    if (
      s.pqPrevious.get(profileId)?.some((entry) => entry.id === enrolmentId)
    ) {
      pqConflict("enrolled");
    }
    if (s.pqEnrolmentEnabled !== true) {
      pqConflict("enrolment_disabled");
    }
    if (body.expected_backup_id !== undefined) {
      if (s.pqEnrolments.has(profileId)) {
        pqConflict("enrolled");
      }
      if (body.expected_backup_id !== s.pqActiveBackups.get(profileId)) {
        pqConflict("backup_changed");
      }
    }
    if (s.pqNonces.has(fields.nonce)) {
      badEnrolment("nonce_reused");
    }
    const deviceKeys = [...body.device_keys].sort((a, b) =>
      a < b ? -1 : Number(a > b)
    );
    requirePqEnrolmentDevices(profileId, fields, deviceKeys);
    const current = s.pqEnrolments.get(profileId) || null;
    const resetOf = current ? supersede(profileId, current) : null;
    const record = {
      id: enrolmentId,
      profile_id: profileId,
      wallet: fields.wallet,
      key_type: fields.key_type,
      root_key_hash: fields.root_key_hash,
      control_key_hash: fields.control_key_hash,
      previous_root_key_hash: fields.previous_root_key_hash,
      device_set: fields.device_set,
      nonce: fields.nonce,
      device_keys: deviceKeys,
      issued_at: fields.issued_at,
      wallet_signature: signature,
      verified_via: "eoa",
      created_at: now(),
      reset_of: resetOf,
    };
    s.pqNonces.add(record.nonce);
    s.pqEnrolments.set(profileId, record);
    s.pqGrants.set(record.id, []);
    s.pqKeys.set(
      record.id,
      new Map([
        [record.root_key_hash, { role: "root", device: null }],
        [record.control_key_hash, { role: "control", device: null }],
      ])
    );
    emitPqChanged(profileId);
    return record;
  }

  const firstInbox = require("./fakeFirstInbox.cjs").fakeFirstInbox({
    s,
    now,
    domain: PQ_DOMAIN,
    conflict: pqConflict,
    verify: verifyPqEnrolment,
    verifyDevice: verifyEd25519,
    active: activeDevicesOf,
    save: storePqEnrolment,
  });

  const invalidGrant = (reason) => fail(400, "E2EE_BAD_PQ_GRANT", { reason });

  /** The device's registered wallet-grant suites. */
  const registeredSuites = (device) =>
    device.grant.version === 2
      ? device.grant.ciphersuites
      : [device.grant.ciphersuite];

  /** The backend's grant field rules (findE2eePqGrantFieldProblem), then expiry. */
  function checkPqGrantFields(grant) {
    if (grant.version !== 3) {
      invalidGrant("version");
    }
    const hashes = [
      grant.enrolment,
      grant.device_key,
      grant.approval_key_hash,
      grant.signer_key_hash,
    ];
    if (
      !hashes.every(
        (value) => typeof value === "string" && /^0x[0-9a-f]{64}$/.test(value)
      )
    ) {
      invalidGrant("hash_format");
    }
    if (!isCanonicalSuites(grant.ciphersuites)) {
      invalidGrant("ciphersuites");
    }
    const { issued_at: issuedAt, expires_at: expiresAt } = grant;
    if (!Number.isSafeInteger(issuedAt) || !Number.isSafeInteger(expiresAt)) {
      invalidGrant("time_format");
    }
    if (issuedAt <= 0 || expiresAt <= issuedAt) {
      invalidGrant("time_order");
    }
    if (expiresAt % 60 !== 0) {
      invalidGrant("expiry_alignment");
    }
    if (expiresAt - issuedAt > GRANT_MAX_LIFETIME_S) {
      invalidGrant("lifetime");
    }
    if (issuedAt * 1000 > now() + PQ_AHEAD_MS) {
      invalidGrant("issued_in_future");
    }
    if (expiresAt * 1000 <= now()) {
      invalidGrant("expired");
    }
  }

  /** Section 3 for one grant appended to the stored (all valid) ones. */
  function checkPqGrantChain(grant, device, keys) {
    const suites = registeredSuites(device);
    if (
      grant.ciphersuites.length !== suites.length ||
      grant.ciphersuites.some((suite, index) => suite !== suites[index])
    ) {
      invalidGrant("ciphersuites_mismatch");
    }
    const signer = keys.get(grant.signer_key_hash);
    if (!signer) {
      invalidGrant("signer_unknown");
    }
    const signerDevice = signer.device ? s.devices.get(signer.device) : null;
    if (signerDevice && signerDevice.revoked_at !== null) {
      invalidGrant("signer_revoked");
    }
    const approvalHash = grant.approval_key_hash;
    // v1.2 (10.1): an unbound control key signs only its binding grant.
    if (
      signer.role === "control" &&
      !signer.device &&
      approvalHash !== grant.signer_key_hash
    ) {
      invalidGrant("control_key_unbound");
    }
    if (approvalHash === ZERO32) {
      return;
    }
    if (
      device.approval_public_key === null ||
      pqKeyHash(device.approval_public_key) !== approvalHash
    ) {
      invalidGrant("approval_key_not_announced");
    }
    const bound = keys.get(approvalHash);
    if (bound?.role === "root") {
      invalidGrant("approval_key_is_root");
    }
    if (bound?.device && bound.device !== device.device_key) {
      invalidGrant("approval_key_bound");
    }
  }

  async function checkPqSignature(signerPublicKey, grantId, signature) {
    const bytes =
      typeof signature === "string" &&
      /^[A-Za-z0-9+/]*={0,2}$/.test(signature) &&
      signature.length % 4 === 0
        ? unb64(signature)
        : new Uint8Array(0);
    if (bytes.length !== PQ_SIGNATURE_BYTES) {
      invalidGrant("signature");
    }
    if (!s.pqVerify) {
      return;
    }
    const ok = await Promise.resolve(
      s.pqVerify(
        new Uint8Array(hexBytes(signerPublicKey)),
        new Uint8Array(hexBytes(grantId)),
        bytes
      )
    ).catch(() => false);
    if (!ok) {
      invalidGrant("signature");
    }
  }

  /**
   * POST e2ee/pq/grants (contract 2.2, 3), in the backend's order: fields,
   * idempotence on the id, the signer key, the signature, then the chain.
   * Only valid grants are stored.
   */
  async function createPqGrant(profileId, body) {
    const grant = body.grant
      ? {
          ...body.grant,
          enrolment: lower(body.grant.enrolment),
          device_key: lower(body.grant.device_key),
          approval_key_hash: lower(body.grant.approval_key_hash),
          signer_key_hash: lower(body.grant.signer_key_hash),
        }
      : null;
    if (!grant || grant.profile !== profileId) {
      invalidGrant("profile");
    }
    checkPqGrantFields(grant);
    const grantId = lower(hashTypedData(keyGrantTypedData(grant)));
    for (const grants of s.pqGrants.values()) {
      const stored = grants.find((item) => item.id === grantId);
      if (stored) {
        if (grant.enrolment !== s.pqEnrolments.get(profileId)?.id) {
          invalidGrant("enrolment");
        }
        return stored;
      }
    }
    const signerPublicKey = lower(body.signer_public_key);
    if (
      !isHex(signerPublicKey, 32) ||
      pqKeyHash(signerPublicKey) !== grant.signer_key_hash
    ) {
      invalidGrant("signer_key_hash");
    }
    await checkPqSignature(signerPublicKey, grantId, body.signature);
    const enrolment = s.pqEnrolments.get(profileId);
    if (!enrolment) {
      invalidGrant("not_enrolled");
    }
    if (grant.enrolment !== enrolment.id) {
      invalidGrant("enrolment");
    }
    const device = requireOwnDevice(profileId, grant.device_key);
    const keys = s.pqKeys.get(enrolment.id);
    checkPqGrantChain(grant, device, keys);
    const record = {
      id: grantId,
      seq: s.pqNextSeq++,
      profile_id: profileId,
      enrolment_id: enrolment.id,
      device_key: device.device_key,
      approval_key_hash: grant.approval_key_hash,
      ciphersuites: [...grant.ciphersuites],
      issued_at: grant.issued_at,
      expires_at: grant.expires_at,
      signer_key_hash: grant.signer_key_hash,
      signer_public_key: signerPublicKey,
      signature: body.signature,
      created_at: now(),
    };
    s.pqGrants.get(enrolment.id).push(record);
    if (record.approval_key_hash !== ZERO32) {
      const existing = keys.get(record.approval_key_hash);
      keys.set(record.approval_key_hash, {
        role: existing?.role ?? "approval",
        device: device.device_key,
      });
    }
    emitPqChanged(profileId);
    return record;
  }

  /** GET e2ee/profiles/{profile_id}/pq (contract 7). */
  function getProfilePq(targetProfileId) {
    const enrolment = s.pqEnrolments.get(targetProfileId) || null;
    return {
      profile_id: targetProfileId,
      enrolment,
      previous_enrolments: s.pqPrevious.get(targetProfileId) || [],
      grants: pqGrantsOf(enrolment),
      devices: [...s.devices.values()]
        .filter((device) => device.profile_id === targetProfileId)
        .map((device) => ({
          device_key: device.device_key,
          created_at: device.created_at,
          revoked_at: device.revoked_at,
          approval_public_key: device.approval_public_key,
          approval_key_signature:
            s.pqAnnouncements.get(device.device_key) ?? null,
        })),
      cutoff_at: s.pqCutoffAt,
    };
  }

  /** Counts every suite, as the backend's status does. */
  function keyPackageStatus(deviceKey) {
    const pool = s.keyPackages.get(deviceKey) || newPool();
    const t = now() / 1000;
    const lastResort = [...pool.lastResort.values()].map((kp) => kp.expires_at);
    return {
      device_key: deviceKey,
      one_time_available: pool.oneTime.filter((kp) => kp.expires_at > t).length,
      last_resort_expires_at: lastResort.length
        ? Math.max(...lastResort)
        : null,
    };
  }

  function uploadKeyPackages(profileId, deviceKey, body) {
    const device = requireOwnDevice(profileId, deviceKey);
    const items = body.key_packages || [];
    if (items.length < 1 || items.length > 100) {
      fail(400, "E2EE_TOO_LARGE");
    }
    // D172: each KeyPackage names a suite this device's grant allows, with
    // at most one last-resort per suite.
    const suites = deviceSuites(device);
    const parsed = items.map((item) => {
      const bytes = unb64(item.data);
      if (bytes.length > MAX_KEY_PACKAGE_BYTES) {
        fail(413, "E2EE_TOO_LARGE");
      }
      const suite = keyPackageSuite(bytes);
      if (suite === null || !suites.includes(suite)) {
        fail(400, "E2EE_BAD_REQUEST");
      }
      return { ...item, suite };
    });
    const lastResortSuites = parsed
      .filter((item) => item.last_resort)
      .map((item) => item.suite);
    if (new Set(lastResortSuites).size !== lastResortSuites.length) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    const replace = body.replace_one_time;
    if (
      replace !== undefined &&
      (!s.replaceOneTime || typeof replace !== "boolean")
    ) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    const pool = s.keyPackages.get(deviceKey);
    // Retention (7.2): KeyPackages are pruned at expiry.
    pool.oneTime = pool.oneTime.filter((kp) => kp.expires_at > now() / 1000);
    // An updated client replaces its own unclaimed one-time KeyPackages of
    // the uploaded suites; claimed and last-resort ones are untouched.
    const uploaded = new Set(parsed.map((item) => item.suite));
    const kept =
      replace === true
        ? pool.oneTime.filter((kp) => !uploaded.has(kp.suite))
        : pool.oneTime;
    if (
      kept.length + parsed.filter((item) => !item.last_resort).length >
      MAX_ONE_TIME
    ) {
      fail(409, "E2EE_TOO_LARGE");
    }
    pool.oneTime = kept;
    for (const item of parsed) {
      const kp = {
        data: item.data,
        expires_at: item.expires_at,
        suite: item.suite,
      };
      if (item.last_resort) {
        pool.lastResort.set(item.suite, kp);
      } else {
        if (pool.oneTime.length >= MAX_ONE_TIME) {
          fail(409, "E2EE_TOO_LARGE");
        }
        pool.oneTime.push(kp);
      }
    }
    return keyPackageStatus(deviceKey);
  }

  function getMe(profileId) {
    const devices = [...s.devices.values()].filter(
      (d) =>
        d.profile_id === profileId &&
        (d.revoked_at === null || now() - d.revoked_at <= REVOKED_VISIBLE_MS)
    );
    return {
      profile_id: profileId,
      devices,
      key_packages: devices
        .filter(isActive)
        .map((d) => keyPackageStatus(d.device_key)),
      max_devices: MAX_DEVICES,
      attachments_enabled: s.attachmentsEnabled,
      ...(s.pqEnabled
        ? {
            pq_cutoff_at: s.pqCutoffAt,
            ...(options.legacyPqApi
              ? { pq_enrolment_enabled: s.pqEnrolmentEnabled }
              : {
                  pq_enrolment_enabled: false,
                  pq_first_enrolment_enabled: s.pqEnrolmentEnabled,
                  pq_first_enrolment_version: 1,
                  pq_first_enrolment_pending: firstInbox.pending(profileId),
                }),
            pq_enrolment_id: s.pqEnrolments.get(profileId)?.id ?? null,
          }
        : {}),
    };
  }

  /** Mirrors E2EE_ATTACHMENTS_ENABLED: blob routes refuse before any state. */
  function requireAttachments() {
    if (!s.attachmentsEnabled) fail(404, "E2EE_ATTACHMENTS_DISABLED");
  }

  // -- policy (7.1) -------------------------------------------------------------

  /**
   * Mirrors the backend's shared DM admission (DirectMessageAdmissionService):
   * the caller's own block is BLOCKED; the target's block of the caller is
   * POLICY with the same reason as NOBODY, so it is never disclosed.
   */
  function admissionReason(callerProfileId, targetProfileId) {
    if (s.blocks.has(`${callerProfileId}>${targetProfileId}`)) {
      return "DM_SENDER_BLOCKED_RECIPIENT";
    }
    if (s.blocks.has(`${targetProfileId}>${callerProfileId}`)) {
      return "DM_RECIPIENT_NOT_ACCEPTING";
    }
    const follows = s.follows.has(`${targetProfileId}>${callerProfileId}`);
    const dm = s.dmPolicy.get(targetProfileId) || "EVERYONE";
    if (dm === "NOBODY") {
      return "DM_RECIPIENT_NOT_ACCEPTING";
    }
    if (dm === "PEOPLE_I_FOLLOW" && !follows) {
      return "DM_RECIPIENT_PEOPLE_I_FOLLOW_ONLY";
    }
    if (dm === "GROUP_MEMBERS") {
      const group = s.dmGroups.get(targetProfileId);
      if (!group) {
        // A missing group fails closed to people the target follows.
        return follows ? null : "DM_RECIPIENT_PEOPLE_I_FOLLOW_ONLY";
      }
      if (group.members.has(callerProfileId)) return null;
      if (group.allowFollowed && follows) return null;
      return "DM_RECIPIENT_GROUP_MEMBERS_ONLY";
    }
    return null;
  }

  function decide(callerProfileId, targetProfileId, suite = E2EE_CIPHERSUITE) {
    const reason =
      callerProfileId === targetProfileId
        ? null
        : admissionReason(callerProfileId, targetProfileId);
    if (reason) {
      return {
        status: reason === "DM_SENDER_BLOCKED_RECIPIENT" ? "BLOCKED" : "POLICY",
        reason,
      };
    }
    return {
      status:
        joinableDevicesOf(targetProfileId, suite).length > 0
          ? "OK"
          : "NO_DEVICES",
      reason: null,
    };
  }

  /** A profile already in the group skips admission; only devices count. */
  const rosterStatus = (targetProfileId, suite) =>
    joinableDevicesOf(targetProfileId, suite).length > 0 ? "OK" : "NO_DEVICES";

  function policy(callerProfileId, targetProfileId, suite) {
    return decide(callerProfileId, targetProfileId, suite).status;
  }

  function lastResortKeyPackage(deviceKey, suite) {
    const lastResort = s.keyPackages.get(deviceKey)?.lastResort.get(suite);
    return lastResort && lastResort.expires_at > now() / 1000
      ? { data: lastResort.data, last_resort: true }
      : null;
  }

  function popKeyPackage(deviceKey, suite) {
    const pool = s.keyPackages.get(deviceKey);
    if (!pool) {
      return null;
    }
    const t = now() / 1000;
    pool.oneTime = pool.oneTime.filter((kp) => kp.expires_at > t);
    const index = pool.oneTime.findIndex((kp) => kp.suite === suite);
    if (index >= 0) {
      const [oneTime] = pool.oneTime.splice(index, 1);
      return { data: oneTime.data, last_resort: false };
    }
    return lastResortKeyPackage(deviceKey, suite);
  }

  /** Counts one hit in a fixed window; true while within `limit`. */
  function withinClaimLimit(key, limit) {
    const windowMs = s.claimLimits.windowMs;
    const t = now();
    const counter = `${key}:${t - (t % windowMs)}`;
    const hits = (s.claimCounters.get(counter) || 0) + 1;
    s.claimCounters.set(counter, hits);
    return hits <= limit;
  }

  /** The claim body's fields the server knows (see `strictClaimFields`). */
  function claimFieldsKnown(body) {
    const known = new Set([
      "targets",
      "claimer_device_key",
      "ciphersuite",
      "group",
      ...(s.pqEnabled ? ["pq_aware"] : []),
    ]);
    return Object.keys(body).every((field) => known.has(field));
  }

  function claim(profileId, body) {
    if (s.strictClaimFields && !claimFieldsKnown(body)) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    const claimerDevice = requireOwnDevice(profileId, body.claimer_device_key);
    const claimer = claimerDevice.device_key;
    // The request's suite, else the claimer's (v1 suite or lowest of v2).
    const suite = body.ciphersuite ?? claimerDevice.grant.ciphersuite;
    if (!canJoin(claimerDevice, suite)) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    // Like the server: every claim counts against the claimer's profile.
    if (
      s.claimLimits &&
      !withinClaimLimit(`claim:${profileId}`, s.claimLimits.perProfile)
    ) {
      fail(429, "E2EE_RATE_LIMITED");
    }
    const group = body.group ? s.groups.get(lower(body.group)) : null;
    const claimerInGroup = group ? group.roster.has(claimer) : false;
    const results = (body.targets || []).map((target) => {
      const inRoster =
        claimerInGroup &&
        [...group.roster.values()].some(
          (entry) => entry.profile_id === target.profile_id
        );
      const status = inRoster
        ? rosterStatus(target.profile_id, suite)
        : policy(profileId, target.profile_id, suite);
      if (status !== "OK") {
        return { profile_id: target.profile_id, status, key_packages: [] };
      }
      const wanted = target.device_keys
        ? new Set(target.device_keys.map(lower))
        : null;
      const keyPackages = [];
      for (const device of joinableDevicesOf(target.profile_id, suite)) {
        if (wanted && !wanted.has(device.device_key)) {
          continue;
        }
        if (!pqClaimable(device, body.pq_aware === true)) {
          continue;
        }
        // Past the per-device claim limit the server hands out the
        // last-resort KeyPackage instead of a one-time one.
        const limited =
          s.claimLimits &&
          !withinClaimLimit(
            `claimed:${device.device_key}`,
            s.claimLimits.perTargetDevice
          );
        const kp = limited
          ? lastResortKeyPackage(device.device_key, suite)
          : popKeyPackage(device.device_key, suite);
        if (kp) {
          keyPackages.push({
            device,
            key_package: kp.data,
            last_resort: kp.last_resort,
          });
        }
      }
      return {
        profile_id: target.profile_id,
        status,
        key_packages: keyPackages,
      };
    });
    return { results };
  }

  function eligibility(profileId, body) {
    const suite = body.ciphersuite ?? E2EE_CIPHERSUITE;
    return {
      results: (body.profile_ids || []).map((target) => {
        const { status, reason } = decide(profileId, target, suite);
        return {
          profile_id: target,
          status,
          active_devices: joinableDevicesOf(target, suite).length,
          ...(reason ? { reason } : {}),
        };
      }),
    };
  }

  // -- groups -------------------------------------------------------------------

  function addToRoster(group, deviceKey, profileId, joinedEpoch) {
    group.roster.set(deviceKey, {
      device_key: deviceKey,
      profile_id: profileId,
      joined_epoch: joinedEpoch,
    });
    const periods = group.history.get(deviceKey) || [];
    periods.push({ joined_epoch: joinedEpoch, removed_epoch: null });
    group.history.set(deviceKey, periods);
  }

  function removeFromRoster(group, deviceKey, removedEpoch) {
    group.roster.delete(deviceKey);
    const periods = group.history.get(deviceKey) || [];
    const open = periods.find((p) => p.removed_epoch === null);
    if (open) {
      open.removed_epoch = Math.max(open.joined_epoch, removedEpoch);
    }
  }

  const groupView = (group, includeRoster) => ({
    group: group.g,
    epoch: group.epoch,
    commit_key: group.commitKeys.get(group.epoch),
    last_seq: group.items.length,
    created_at: group.createdAt,
    updated_at: group.updatedAt,
    roster: includeRoster
      ? [...group.roster.values()].map((entry) => ({ ...entry }))
      : [],
  });

  function requireGroup(g) {
    const group = s.groups.get(lower(g));
    if (!group) {
      fail(404, "E2EE_NOT_FOUND");
    }
    return group;
  }

  const rosterProfiles = (group) => [
    ...new Set([...group.roster.values()].map((e) => e.profile_id)),
  ];

  function createGroup(profileId, body) {
    const creator = requireOwnDevice(profileId, body.creator_device_key);
    const g = lower(body.group);
    if (!isHex(g, 32) || !isHex(lower(body.commit_key), 32)) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    const existing = s.groups.get(g);
    if (existing) {
      if (
        existing.epoch === 0 &&
        existing.commitKeys.get(0) === lower(body.commit_key) &&
        existing.roster.has(creator.device_key)
      ) {
        return groupView(existing, true);
      }
      fail(409, "E2EE_EPOCH_CONFLICT", { current_epoch: existing.epoch });
    }
    // Unenrolled owners can create a group even after the general cutoff.
    if (s.pqEnrolments.has(profileId)) {
      checkPqRosterAdds([creator.device_key]);
    }
    const group = {
      g,
      epoch: 0,
      commitKeys: new Map([[0, lower(body.commit_key)]]),
      createdAt: now(),
      updatedAt: now(),
      items: [],
      roster: new Map(),
      history: new Map(),
      commits: new Set(),
      proposals: new Map(),
    };
    addToRoster(group, creator.device_key, profileId, 0);
    s.groups.set(g, group);
    return groupView(group, true);
  }

  function getGroup(profileId, g, deviceKey) {
    const device = requireOwnDevice(profileId, deviceKey);
    const group = requireGroup(g);
    if (group.roster.has(device.device_key)) {
      return groupView(group, true);
    }
    if (group.history.has(device.device_key)) {
      return groupView(group, false);
    }
    fail(404, "E2EE_NOT_MEMBER");
  }

  function checkEntryShape(group, body) {
    if (body.epoch !== group.epoch) {
      fail(
        409,
        body.kind === "commit" ? "E2EE_EPOCH_CONFLICT" : "E2EE_EPOCH_STALE",
        { current_epoch: group.epoch }
      );
    }
    const data = unb64(body.data || "");
    if (!ENTRY_BUCKETS.includes(data.length)) {
      fail(413, "E2EE_TOO_LARGE");
    }
    if (lower(body.entry_hash) !== keccak256(data)) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    const digest = entryDigest(
      group.g,
      body.epoch,
      body.kind,
      lower(body.entry_hash),
      lower(body.epoch_commitment),
      lower(body.next_commit_key),
      data.length
    );
    if (
      !verifyEd25519(group.commitKeys.get(group.epoch), digest, body.signature)
    ) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    if (
      body.kind === "proposal" &&
      (lower(body.epoch_commitment) !== ZERO32 ||
        lower(body.next_commit_key) !== ZERO32)
    ) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    return data;
  }

  function checkRosterAdds(profileId, group, adds) {
    const inRoster = new Set(rosterProfiles(group));
    for (const key of adds) {
      const device = s.devices.get(key);
      if (!isActive(device)) {
        fail(403, "E2EE_POLICY");
      }
      if (!inRoster.has(device.profile_id) && device.profile_id !== profileId) {
        // Admission only, as the backend: the added device is in hand, so
        // device counts (and their suites) do not apply.
        const reason = admissionReason(profileId, device.profile_id);
        if (reason === "DM_SENDER_BLOCKED_RECIPIENT") {
          fail(403, "E2EE_BLOCKED");
        }
        if (reason) {
          fail(403, "E2EE_POLICY");
        }
      }
    }
  }

  function storeWelcome(profileId, sender, group, welcome, adds) {
    if (!welcome) {
      return { targets: [], welcomeId: null };
    }
    const targets = (welcome.targets || []).map(lower);
    if (!targets.every((key) => adds.includes(key))) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    if (unb64(welcome.data).length > MAX_WELCOME_BYTES) {
      fail(413, "E2EE_TOO_LARGE");
    }
    const record = {
      id: id("w"),
      group: group.g,
      epoch: group.epoch + 1,
      data: welcome.data,
      ratchet_tree: welcome.ratchet_tree || null,
      added_by_profile_id: profileId,
      added_by_device_key: sender,
      created_at: now(),
    };
    s.welcomes.set(record.id, record);
    for (const key of targets) {
      const list = s.deliveries.get(key) || [];
      list.push(record.id);
      s.deliveries.set(key, list);
    }
    return { targets, welcomeId: record.id };
  }

  function submitEntry(profileId, g, body) {
    const group = requireGroup(g);
    const sender = requireOwnDevice(
      profileId,
      body.sender_device_key
    ).device_key;
    if (!group.roster.has(sender)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    if (body.kind !== "commit" && body.kind !== "proposal") {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    checkEntryShape(group, body);
    if (body.kind === "commit" && group.commits.has(group.epoch)) {
      fail(409, "E2EE_EPOCH_CONFLICT", { current_epoch: group.epoch });
    }
    if (
      body.kind === "proposal" &&
      (group.proposals.get(group.epoch) || 0) >= MAX_PROPOSALS_PER_EPOCH
    ) {
      fail(429, "E2EE_RATE_LIMITED");
    }
    const adds =
      body.kind === "commit" ? (body.roster_add || []).map(lower) : [];
    const removes = (body.roster_remove || []).map(lower);
    checkRosterAdds(profileId, group, adds);
    checkPqRosterAdds(adds);
    const before = rosterProfiles(group);
    const welcome =
      body.kind === "commit"
        ? storeWelcome(profileId, sender, group, body.welcome, adds)
        : { targets: [], welcomeId: null };
    const n = group.epoch;
    const item = {
      seq: group.items.length + 1,
      type: "entry",
      epoch: n,
      kind: body.kind,
      data: body.data,
      entry_hash: lower(body.entry_hash),
      epoch_commitment: lower(body.epoch_commitment),
      next_commit_key: lower(body.next_commit_key),
      signature: lower(body.signature),
      roster_add: adds,
      roster_remove: removes,
      epoch_fp: null,
      created_at: now(),
    };
    group.items.push(item);
    group.updatedAt = now();
    if (body.kind === "commit") {
      group.commits.add(n);
      group.epoch = n + 1;
      group.commitKeys.set(n + 1, lower(body.next_commit_key));
      for (const key of removes) {
        if (group.roster.has(key)) {
          removeFromRoster(group, key, n + 1);
        }
      }
      for (const key of adds) {
        addToRoster(group, key, s.devices.get(key).profile_id, n + 1);
      }
    } else {
      group.proposals.set(n, (group.proposals.get(n) || 0) + 1);
      for (const key of removes) {
        const device = s.devices.get(key);
        if (
          group.roster.has(key) &&
          device &&
          device.profile_id === profileId
        ) {
          removeFromRoster(group, key, n);
        }
      }
    }
    const after = rosterProfiles(group);
    emit([...before, ...after], "E2EE_GROUP_EVENT", {
      group: group.g,
      seq: item.seq,
      epoch: n,
      type: "entry",
    });
    for (const key of welcome.targets) {
      const device = s.devices.get(key);
      emit([device.profile_id], "E2EE_WELCOME", {
        device_key: key,
        welcome_id: welcome.welcomeId,
        group: group.g,
      });
    }
    const added = new Set(
      adds
        .map((key) => s.devices.get(key).profile_id)
        .filter((p) => !before.includes(p))
    );
    for (const target of added) {
      s.wakes.push({ profile_id: target, reason: "added", group: group.g });
    }
    return item;
  }

  function visibleTo(group, deviceKey, item) {
    const periods = group.history.get(deviceKey) || [];
    return periods.some(
      (p) =>
        item.epoch >= p.joined_epoch &&
        (p.removed_epoch === null || item.epoch < p.removed_epoch)
    );
  }

  function getLog(profileId, g, query) {
    const device = requireOwnDevice(profileId, query.device_key);
    const group = requireGroup(g);
    if (!group.history.has(device.device_key)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    const after = Number(query.after_seq || 0);
    const limit = Math.min(200, Math.max(1, Number(query.limit || 100)));
    const visible = group.items.filter(
      (item) => item.seq > after && visibleTo(group, device.device_key, item)
    );
    const page = visible.slice(0, limit).map((item) => {
      const copy = structuredClone(item);
      return s.tamper
        ? s.tamper(copy, { profileId, deviceKey: device.device_key })
        : copy;
    });
    const more = visible.length > limit;
    return {
      items: page,
      next_after_seq: more ? page[page.length - 1].seq : null,
      group: groupView(group, group.roster.has(device.device_key)),
    };
  }

  function sendMessage(profileId, g, body) {
    const group = requireGroup(g);
    const sender = requireOwnDevice(
      profileId,
      body.sender_device_key
    ).device_key;
    if (!group.roster.has(sender)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    if (body.epoch !== group.epoch) {
      fail(409, "E2EE_EPOCH_STALE", { current_epoch: group.epoch });
    }
    const data = unb64(body.data || "");
    if (!MESSAGE_BUCKETS.includes(data.length)) {
      fail(413, "E2EE_TOO_LARGE");
    }
    if (
      typeof body.epoch_fp !== "string" ||
      !/^[0-9a-f]{16}$/.test(body.epoch_fp)
    ) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    const notify = (body.notify || []).slice(0, 200);
    const item = {
      seq: group.items.length + 1,
      type: "message",
      epoch: group.epoch,
      kind: null,
      data: body.data,
      entry_hash: null,
      epoch_commitment: null,
      next_commit_key: null,
      signature: null,
      roster_add: [],
      roster_remove: [],
      epoch_fp: body.epoch_fp,
      created_at: now(),
    };
    group.items.push(item);
    group.updatedAt = now();
    s.notifyLog.push({
      group: group.g,
      sender_profile_id: profileId,
      hints: structuredClone(notify),
    });
    const roster = new Set(rosterProfiles(group));
    for (const hint of notify) {
      if (roster.has(hint.profile_id) && hint.profile_id !== profileId) {
        s.wakes.push({
          profile_id: hint.profile_id,
          reason: "message",
          group: group.g,
        });
      }
    }
    emit(rosterProfiles(group), "E2EE_GROUP_EVENT", {
      group: group.g,
      seq: item.seq,
      epoch: item.epoch,
      type: "message",
    });
    return { seq: item.seq, created_at: item.created_at };
  }

  function repairRoster(profileId, g, body) {
    const group = requireGroup(g);
    const requester = requireOwnDevice(
      profileId,
      body.requester_device_key
    ).device_key;
    if (!group.roster.has(requester)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    if (body.epoch !== group.epoch) {
      fail(409, "E2EE_EPOCH_STALE", { current_epoch: group.epoch });
    }
    const keys = (body.device_keys || []).map(lower);
    if (
      !verifyEd25519(
        group.commitKeys.get(group.epoch),
        rosterDigest(group.g, group.epoch, keys),
        body.signature
      )
    ) {
      fail(400, "E2EE_BAD_SIGNATURE");
    }
    const wanted = new Set(keys);
    const adds = keys.filter((key) => !group.roster.has(key));
    checkRosterAdds(profileId, group, adds);
    for (const key of [...group.roster.keys()]) {
      if (!wanted.has(key)) {
        removeFromRoster(group, key, group.epoch);
      }
    }
    for (const key of adds) {
      addToRoster(group, key, s.devices.get(key).profile_id, group.epoch);
    }
    s.rosterRepairs = (s.rosterRepairs || 0) + 1;
    emit(rosterProfiles(group), "E2EE_ROSTER_CHANGED", {
      group: group.g,
      epoch: group.epoch,
    });
    return groupView(group, true);
  }

  function getWelcomes(profileId, deviceKey) {
    requireOwnDevice(profileId, deviceKey);
    return (s.deliveries.get(deviceKey) || [])
      .map((wid) => s.welcomes.get(wid))
      .filter(Boolean)
      .slice(0, 50);
  }

  function ackWelcome(profileId, deviceKey, welcomeId) {
    requireOwnDevice(profileId, deviceKey);
    s.deliveries.set(
      deviceKey,
      (s.deliveries.get(deviceKey) || []).filter((wid) => wid !== welcomeId)
    );
    return {};
  }

  function deviceGroups(profileId, deviceKey) {
    requireOwnDevice(profileId, deviceKey);
    return [...s.groups.values()]
      .filter((group) => group.roster.has(deviceKey))
      .map((group) => ({
        group: group.g,
        epoch: group.epoch,
        last_seq: group.items.length,
        joined_epoch: group.roster.get(deviceKey).joined_epoch,
        updated_at: group.updatedAt,
      }));
  }

  function deviceInboxStatus(profileId, deviceKey) {
    requireOwnDevice(profileId, deviceKey);
    const hasDelivery = (s.deliveries.get(deviceKey)?.length ?? 0) > 0;
    const hasUnjoinedChat = [...s.groups.values()].some(
      (group) =>
        !group.roster.has(deviceKey) &&
        [...group.roster.values()].some((row) => row.profile_id === profileId)
    );
    return {
      has_pending_chats: hasDelivery || hasUnjoinedChat,
      has_queued_welcomes: hasDelivery,
    };
  }

  // -- blobs --------------------------------------------------------------------

  function createBlob(profileId, body) {
    requireAttachments();
    const uploader = requireOwnDevice(
      profileId,
      body.uploader_device_key
    ).device_key;
    const group = requireGroup(body.group);
    if (!group.roster.has(uploader)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    if (body.size > MAX_BLOB_BYTES || body.chunk_count < 1) {
      fail(413, "E2EE_TOO_LARGE");
    }
    const blob = {
      blob_id: `0x${crypto.randomBytes(16).toString("hex")}`,
      group: group.g,
      size: body.size,
      chunk_count: body.chunk_count,
      complete: false,
      created_at: now(),
      uploader,
      chunks: new Map(),
    };
    s.blobs.set(blob.blob_id, blob);
    return blobView(blob);
  }

  const blobView = (blob) => ({
    blob_id: blob.blob_id,
    group: blob.group,
    size: blob.size,
    chunk_count: blob.chunk_count,
    complete: blob.complete,
    created_at: blob.created_at,
  });

  function requireBlob(blobId) {
    const blob = s.blobs.get(lower(blobId));
    if (!blob) {
      fail(404, "E2EE_NOT_FOUND");
    }
    return blob;
  }

  function putChunk(profileId, blobId, index, body) {
    requireAttachments();
    const blob = requireBlob(blobId);
    requireOwnDevice(profileId, blob.uploader);
    if (blob.complete || index < 0 || index >= blob.chunk_count) {
      fail(400, "E2EE_TOO_LARGE");
    }
    const data = unb64(body.data);
    if (data.length > MAX_CHUNK_BYTES) {
      fail(413, "E2EE_TOO_LARGE");
    }
    blob.chunks.set(index, body.data);
    return blobView(blob);
  }

  function completeBlob(profileId, blobId) {
    requireAttachments();
    const blob = requireBlob(blobId);
    requireOwnDevice(profileId, blob.uploader);
    const total = [...blob.chunks.values()].reduce(
      (sum, data) => sum + unb64(data).length,
      0
    );
    if (blob.chunks.size !== blob.chunk_count || total !== blob.size) {
      fail(400, "E2EE_TOO_LARGE");
    }
    blob.complete = true;
    return blobView(blob);
  }

  function getChunk(profileId, blobId, index, deviceKey) {
    requireAttachments();
    const device = requireOwnDevice(profileId, deviceKey);
    const blob = requireBlob(blobId);
    const group = requireGroup(blob.group);
    // D172: a profile keeps reading a superseded conversation's attachments
    // from its next device (any of its devices was ever on the roster).
    const profileWasMember = [...group.history.keys()].some(
      (key) => s.devices.get(key)?.profile_id === device.profile_id
    );
    if (!profileWasMember) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    const data = blob.chunks.get(index);
    if (!blob.complete || data === undefined) {
      fail(404, "E2EE_NOT_FOUND");
    }
    return { data };
  }

  // -- reports ------------------------------------------------------------------

  function report(profileId, body) {
    const reporter = requireOwnDevice(
      profileId,
      body.reporter_device_key
    ).device_key;
    const group = requireGroup(body.group);
    if (!group.history.has(reporter)) {
      fail(404, "E2EE_NOT_MEMBER");
    }
    const bodyBytes = unb64(body.body);
    const verified = verifyEd25519(
      lower(body.sender_device_key),
      messageDigest(group.g, body.epoch, bodyBytes),
      body.signature
    );
    const sender = s.devices.get(lower(body.sender_device_key));
    const record = {
      id: id("r"),
      verified,
      sender_profile_id: verified && sender ? sender.profile_id : null,
      created_at: now(),
    };
    s.reports.push({
      ...record,
      reporter_profile_id: profileId,
      reason: body.reason,
      notes: body.notes || null,
      body: body.body,
    });
    return record;
  }

  // -- history backup ----------------------------------------------------------
  // Same rules as the backend's /e2ee/backup* routes: one active and one
  // pending generation per profile, server-assigned seq with the
  // expected_seq append precondition, bucket-sized chunks and a quota. The
  // envelope and chunks stay opaque here, as on the server.

  const BACKUP_BUCKETS = [4096, 16384, 65536, 262144, 1048576];
  const BACKUP_QUOTA_BYTES = 256 * 1024 * 1024;

  const backupGenerations = (profileId) =>
    [...s.backups.values()].filter((gen) => gen.profileId === profileId);
  const backupUsage = (profileId) =>
    backupGenerations(profileId).reduce((sum, gen) => sum + gen.backup.size, 0);

  function ownBackup(profileId, backupId) {
    const gen = s.backups.get(lower(backupId));
    if (!gen || gen.profileId !== profileId) {
      fail(404, "E2EE_NOT_FOUND");
    }
    return gen;
  }

  /** Drops the profile's generations except `keepId` (null: keep the active one). */
  function dropBackups(profileId, keepId) {
    for (const [id, gen] of s.backups) {
      const kept = keepId === null ? gen.backup.active : id === keepId;
      if (gen.profileId === profileId && !kept) {
        s.backups.delete(id);
      }
    }
  }

  function backupStatus(profileId) {
    const active = backupGenerations(profileId).find((gen) => gen.backup.active);
    return {
      backup: active ? { ...active.backup } : null,
      used_bytes: backupUsage(profileId),
      quota_bytes: BACKUP_QUOTA_BYTES,
      max_chunk_bytes: 1048576,
      chunk_buckets: BACKUP_BUCKETS,
    };
  }

  function createBackup(profileId, body) {
    requireOwnDevice(profileId, body.device_key);
    // A new pending generation replaces an unfinished one.
    dropBackups(profileId, null);
    const backup = {
      backup_id: body.backup_id,
      envelope: body.envelope,
      active: false,
      chunk_count: 0,
      size: 0,
      next_seq: 1,
      created_at: now(),
      updated_at: now(),
      activated_at: null,
    };
    s.backups.set(lower(body.backup_id), {
      backup,
      profileId,
      chunks: new Map(),
    });
    return { ...backup };
  }

  function activateBackup(profileId, backupId, body) {
    requireOwnDevice(profileId, body.device_key);
    const gen = ownBackup(profileId, backupId);
    dropBackups(profileId, lower(backupId));
    gen.backup = {
      ...gen.backup,
      active: true,
      activated_at: gen.backup.activated_at ?? now(),
    };
    return { ...gen.backup };
  }

  function appendBackupChunk(profileId, backupId, body) {
    requireOwnDevice(profileId, body.device_key);
    const gen = ownBackup(profileId, backupId);
    const size = Buffer.from(String(body.data || ""), "base64").length;
    if (!BACKUP_BUCKETS.includes(size)) {
      fail(400, "E2EE_BAD_REQUEST");
    }
    if (
      body.expected_seq !== undefined &&
      body.expected_seq !== gen.backup.next_seq
    ) {
      fail(409, "E2EE_BACKUP_SEQ_CONFLICT");
    }
    if (backupUsage(profileId) + size > BACKUP_QUOTA_BYTES) {
      fail(413, "E2EE_BACKUP_QUOTA");
    }
    const meta = { seq: gen.backup.next_seq, size, created_at: now() };
    gen.chunks.set(meta.seq, { data: body.data, meta });
    gen.backup = {
      ...gen.backup,
      next_seq: meta.seq + 1,
      chunk_count: gen.backup.chunk_count + 1,
      size: gen.backup.size + size,
      updated_at: now(),
    };
    return { ...meta };
  }

  function listBackupChunks(profileId, backupId, query) {
    const gen = ownBackup(profileId, backupId);
    const afterSeq = Number(query.after_seq || 0);
    const limit = Number(query.limit || 500);
    const all = [...gen.chunks.values()]
      .map((chunk) => chunk.meta)
      .filter((meta) => meta.seq > afterSeq)
      .sort((a, b) => a.seq - b.seq);
    const items = all.slice(0, limit);
    return {
      items,
      next_after_seq: all.length > limit ? items.at(-1).seq : null,
    };
  }

  function getBackupChunk(profileId, backupId, seq) {
    const chunk = ownBackup(profileId, backupId).chunks.get(seq);
    if (!chunk) {
      fail(404, "E2EE_NOT_FOUND");
    }
    return { seq, data: chunk.data };
  }

  function compactBackup(profileId, backupId, body) {
    requireOwnDevice(profileId, body.device_key);
    const gen = ownBackup(profileId, backupId);
    // Deleting the current key while iterating a Map is safe.
    for (const seq of gen.chunks.keys()) {
      if (seq <= body.through_seq) {
        gen.chunks.delete(seq);
      }
    }
    const rest = [...gen.chunks.values()];
    gen.backup = {
      ...gen.backup,
      chunk_count: rest.length,
      size: rest.reduce((sum, chunk) => sum + chunk.meta.size, 0),
    };
    return { ...gen.backup };
  }

  function deleteBackups(profileId) {
    for (const [id, gen] of s.backups) {
      if (gen.profileId === profileId) {
        s.backups.delete(id);
      }
    }
    return {};
  }

  // -- routing ------------------------------------------------------------------

  const routes = [
    ["GET", /^e2ee\/me$/, (c) => getMe(c.profileId)],
    ["POST", /^e2ee\/devices$/, (c) => registerDevice(c.profileId, c.body)],
    [
      "POST",
      /^e2ee\/devices\/login-grant$/,
      (c) => registerLoginGrantDevice(c.profileId, c.body),
    ],
    [
      "GET",
      /^e2ee\/devices\/(0x[0-9a-f]+)$/,
      (c, [key]) => s.devices.get(key) || fail(404, "E2EE_NOT_FOUND"),
    ],
    [
      "GET",
      /^e2ee\/profiles\/([^/]+)\/devices$/,
      (c, [pid]) => {
        // D172: only devices able to join groups of the suite (default 0x004F).
        const suite = c.query?.ciphersuite
          ? Number(c.query.ciphersuite)
          : E2EE_CIPHERSUITE;
        return [...s.devices.values()].filter(
          (d) =>
            d.profile_id === decodeURIComponent(pid) &&
            canJoin(d, suite) &&
            (d.revoked_at === null ||
              now() - d.revoked_at <= REVOKED_VISIBLE_MS)
        );
      },
    ],
    [
      "POST",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/label$/,
      (c, [key]) => {
        const device = s.devices.get(key);
        if (device?.profile_id !== c.profileId || device.revoked_at !== null) {
          fail(403, "E2EE_NOT_YOUR_DEVICE");
        }
        device.label = c.body.label;
        return device;
      },
    ],
    [
      "POST",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/revoke$/,
      (c, [key]) => revokeDevice(c.profileId, key, c.body),
    ],
    [
      "POST",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/key-packages$/,
      (c, [key]) => uploadKeyPackages(c.profileId, key, c.body),
    ],
    ["POST", /^e2ee\/key-packages\/claim$/, (c) => claim(c.profileId, c.body)],
    ["POST", /^e2ee\/eligibility$/, (c) => eligibility(c.profileId, c.body)],
    ["POST", /^e2ee\/groups$/, (c) => createGroup(c.profileId, c.body)],
    [
      "GET",
      /^e2ee\/groups\/(0x[0-9a-f]+)$/,
      (c, [g]) => getGroup(c.profileId, g, lower(c.query.device_key)),
    ],
    [
      "POST",
      /^e2ee\/groups\/(0x[0-9a-f]+)\/entries$/,
      (c, [g]) => submitEntry(c.profileId, g, c.body),
    ],
    [
      "GET",
      /^e2ee\/groups\/(0x[0-9a-f]+)\/log$/,
      (c, [g]) => getLog(c.profileId, g, c.query),
    ],
    [
      "POST",
      /^e2ee\/groups\/(0x[0-9a-f]+)\/messages$/,
      (c, [g]) => sendMessage(c.profileId, g, c.body),
    ],
    [
      "POST",
      /^e2ee\/groups\/(0x[0-9a-f]+)\/roster$/,
      (c, [g]) => repairRoster(c.profileId, g, c.body),
    ],
    [
      "GET",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/welcomes$/,
      (c, [key]) => getWelcomes(c.profileId, key),
    ],
    [
      "POST",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/welcomes\/([^/]+)\/ack$/,
      (c, [key, wid]) => ackWelcome(c.profileId, key, decodeURIComponent(wid)),
    ],
    [
      "GET",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/groups$/,
      (c, [key]) => deviceGroups(c.profileId, key),
    ],
    [
      "GET",
      /^e2ee\/devices\/(0x[0-9a-f]+)\/inbox-status$/,
      (c, [key]) => deviceInboxStatus(c.profileId, key),
    ],
    ["POST", /^e2ee\/blobs$/, (c) => createBlob(c.profileId, c.body)],
    [
      "PUT",
      /^e2ee\/blobs\/(0x[0-9a-f]+)\/chunks\/(\d+)$/,
      (c, [blob, index]) => putChunk(c.profileId, blob, Number(index), c.body),
    ],
    [
      "POST",
      /^e2ee\/blobs\/(0x[0-9a-f]+)\/complete$/,
      (c, [blob]) => completeBlob(c.profileId, blob),
    ],
    [
      "GET",
      /^e2ee\/blobs\/(0x[0-9a-f]+)\/chunks\/(\d+)$/,
      (c, [blob, index]) =>
        getChunk(c.profileId, blob, Number(index), lower(c.query.device_key)),
    ],
    ["POST", /^e2ee\/reports$/, (c) => report(c.profileId, c.body)],
    [
      "POST",
      PQ_KEY_ROUTE,
      (c, [key]) => announcePqKey(c.profileId, key, c.body),
    ],
    [
      "GET",
      /^e2ee\/pq\/first-enrolment$/,
      (c) => firstInbox.read(c.profileId, c.query?.device_key),
    ],
    [
      "POST",
      /^e2ee\/pq\/first-enrolment$/,
      (c) => firstInbox.request(c.profileId, c.body),
    ],
    [
      "POST",
      /^e2ee\/pq\/first-enrolment\/actions$/,
      (c) => firstInbox.act(c.profileId, c.body),
    ],
    ["POST", PQ_ENROLMENT_ROUTE, (c) => createPqEnrolment(c.profileId, c.body)],
    ["POST", PQ_GRANT_ROUTE, (c) => createPqGrant(c.profileId, c.body)],
    [
      "GET",
      PQ_PROFILE_ROUTE,
      (c, [pid]) => getProfilePq(decodeURIComponent(pid)),
    ],
    // History backup: opaque generations and chunks, as on the server.
    ["GET", /^e2ee\/backup$/, (c) => backupStatus(c.profileId)],
    ["DELETE", /^e2ee\/backup$/, (c) => deleteBackups(c.profileId)],
    ["POST", /^e2ee\/backups$/, (c) => createBackup(c.profileId, c.body)],
    [
      "GET",
      /^e2ee\/backups\/([^/]+)$/,
      (c, [id]) => ({ ...ownBackup(c.profileId, decodeURIComponent(id)).backup }),
    ],
    [
      "POST",
      /^e2ee\/backups\/([^/]+)\/activate$/,
      (c, [id]) => activateBackup(c.profileId, decodeURIComponent(id), c.body),
    ],
    [
      "POST",
      /^e2ee\/backups\/([^/]+)\/chunks$/,
      (c, [id]) =>
        appendBackupChunk(c.profileId, decodeURIComponent(id), c.body),
    ],
    [
      "GET",
      /^e2ee\/backups\/([^/]+)\/chunks$/,
      (c, [id]) =>
        listBackupChunks(c.profileId, decodeURIComponent(id), c.query),
    ],
    [
      "GET",
      /^e2ee\/backups\/([^/]+)\/chunks\/(\d+)$/,
      (c, [id, seq]) =>
        getBackupChunk(c.profileId, decodeURIComponent(id), Number(seq)),
    ],
    [
      "POST",
      /^e2ee\/backups\/([^/]+)\/compact$/,
      (c, [id]) => compactBackup(c.profileId, decodeURIComponent(id), c.body),
    ],
  ];

  function takeFault(method, path) {
    const index = s.faults.findIndex(
      (f) => f.method === method && f.path.test(path) && f.times !== 0
    );
    if (index < 0) {
      return null;
    }
    const fault = s.faults[index];
    if (fault.times > 0) {
      fault.times -= 1;
    }
    return fault;
  }

  /** Never throws: returns { status, body } like an HTTP response. */
  async function handle(method, rawPath, input = {}) {
    const path = rawPath.replace(/^\/?(api\/)?/, "").split("?")[0];
    const profileId = input.profileId;
    const record = { method, path, profileId, status: 0, code: null };
    s.requests.push(record);
    if (!profileId) {
      return {
        status: 401,
        body: { error: "unauthorized", code: "UNAUTHORIZED" },
      };
    }
    if (s.gate && method === "POST" && s.gate.path.test(path)) {
      const gate = s.gate;
      await new Promise((resolve) => {
        gate.waiters.push(resolve);
        for (const notify of gate.arrivals.splice(0)) {
          notify();
        }
      });
    }
    const fault = takeFault(method, path);
    if (fault) {
      record.status = fault.status;
      record.code = fault.code || null;
      return {
        status: fault.status,
        body: { error: fault.code || "fault", code: fault.code || null },
      };
    }
    refreshPqSummaries();
    for (const [routeMethod, pattern, run] of routes) {
      const match = routeMethod === method ? pattern.exec(path) : null;
      if (!match || (!s.pqEnabled && PQ_ROUTES.has(pattern))) {
        continue;
      }
      try {
        const body = await run(
          {
            profileId,
            body: structuredClone(input.body || {}),
            query: input.query || {},
          },
          match.slice(1).map(lower)
        );
        record.status = 200;
        return { status: 200, body: structuredClone(body) };
      } catch (error) {
        if (error instanceof HttpError) {
          record.status = error.status;
          record.code = error.code;
          return {
            status: error.status,
            body: { error: error.code, code: error.code, ...error.extra },
          };
        }
        throw error;
      }
    }
    return {
      status: 404,
      body: { error: "not found", code: "E2EE_NOT_FOUND" },
    };
  }

  return {
    handle,
    state: s,
    // Only used to import historical signed rows in the in-process tests.
    async importLegacyPqRecord(profileId, body) {
      return storePqEnrolment(
        profileId,
        body,
        await verifyPqEnrolment(profileId, body)
      );
    },
    /** dmPolicy: "EVERYONE" | "PEOPLE_I_FOLLOW" | "NOBODY" | "GROUP_MEMBERS". */
    setDmPolicy(profileId, value) {
      s.dmPolicy.set(profileId, value);
    },
    /** GROUP_MEMBERS with the given members; followed profiles bypass by default. */
    setDmGroup(profileId, memberProfileIds, allowFollowed = true) {
      s.dmPolicy.set(profileId, "GROUP_MEMBERS");
      s.dmGroups.set(profileId, {
        members: new Set(memberProfileIds),
        allowFollowed,
      });
    },
    /** The server attachment switch (E2EE_ATTACHMENTS_ENABLED). */
    setAttachmentsEnabled(enabled) {
      s.attachmentsEnabled = enabled;
    },
    /** `subscriber` follows `target`. */
    follow(subscriber, target) {
      s.follows.add(`${subscriber}>${target}`);
    },
    block(blocker, blocked) {
      s.blocks.add(`${blocker}>${blocked}`);
    },
    unblock(blocker, blocked) {
      s.blocks.delete(`${blocker}>${blocked}`);
    },
    /** Restricts which wallets may sign grants for a profile (2.2 step 4). */
    setWallets(profileId, wallets) {
      s.wallets.set(profileId, new Set(wallets.map(lower)));
      firstInbox.membershipChanged(profileId);
    },
    /** NC8: what session-login stores for a combined sign-in grant. */
    storeLoginGrant({ message, signature, wallet }) {
      const id = lower(hashMessage(message));
      s.loginGrants.set(id, { message, signature, wallet, revoked: false });
      return id;
    },
    /**
     * When the device a combined sign-in grant enrolled was revoked, or
     * null. Like the backend, revoking that device ends the grant too.
     */
    loginGrantRevokedAt(grantId) {
      const id = lower(grantId);
      for (const device of s.devices.values()) {
        if (device.grant_id === id && device.revoked_at !== null) {
          return device.revoked_at;
        }
      }
      return null;
    },
    /**
     * NC8: the wallet's session revoked the grant (DN1 device list). Like
     * the backend, the device that grant enrolled ends with it.
     */
    revokeLoginGrant(grantId) {
      const id = lower(grantId);
      const stored = s.loginGrants.get(id);
      if (stored) {
        stored.revoked = true;
      }
      for (const device of s.devices.values()) {
        if (device.grant_id === id && device.revoked_at === null) {
          endDevice(device, null);
        }
      }
    },
    subscribe(profileId, listener) {
      const set = s.subscribers.get(profileId) || new Set();
      set.add(listener);
      s.subscribers.set(profileId, set);
      return () => set.delete(listener);
    },
    /** Fails matching requests: times -1 = until cleared. */
    addFault(fault) {
      const entry = { times: 1, ...fault };
      s.faults.push(entry);
      return () => {
        s.faults = s.faults.filter((f) => f !== entry);
      };
    },
    clearFaults() {
      s.faults = [];
    },
    /** Applies the server's KeyPackage claim limits (fixed clock windows). */
    limitClaims(limits) {
      s.claimLimits = limits;
    },
    /** false: an API from before replace_one_time, which refuses it (400). */
    setReplaceOneTime(enabled) {
      s.replaceOneTime = enabled;
    },
    /**
     * Holds matching POSTs until released (FIFO), to force races such as two
     * commits for the same epoch.
     */
    hold(path) {
      const gate = { path, waiters: [], arrivals: [] };
      s.gate = gate;
      return {
        waiting: () => gate.waiters.length,
        /** Resolves once a matching POST is being held. */
        arrived: () =>
          gate.waiters.length > 0
            ? Promise.resolve()
            : new Promise((resolve) => gate.arrivals.push(resolve)),
        release() {
          if (s.gate === gate) {
            s.gate = null;
          }
          for (const resolve of gate.waiters.splice(0)) {
            resolve();
          }
        },
      };
    },
    /** Rewrites log items before they are served (split-view tests). */
    setTamper(fn) {
      s.tamper = fn;
    },
    group(g) {
      return s.groups.get(lower(g)) || null;
    },
    /** D172: closes (false: v1 grants and 0x004F refused) or reopens the transition window. */
    setV1GrantsAccepted(accepted) {
      s.v1GrantsAccepted = accepted;
    },
    /**
     * D172 sandbox seed: gives a registered device the record of one
     * enrolled before grant v2, a v1 grant for 0x004F on the same key. The
     * grant is signed by the device's wallet and verified like a
     * registration, so grant, grant id and signature stay consistent. Its
     * KeyPackages are dropped: such a device has none on 0x004E. Jest needs
     * no seed, as it enrolls earlier devices on the earlier engine.
     */
    async markLegacySuiteDevice(deviceKey, signed) {
      const device = s.devices.get(lower(deviceKey));
      // Unknown (undefined) or revoked.
      if (device?.revoked_at !== null) {
        fail(404, "E2EE_NOT_FOUND");
      }
      const grant = signed?.grant;
      if (
        !grant ||
        grant.version !== undefined ||
        lower(grant.device_key) !== device.device_key
      ) {
        fail(400, "E2EE_BAD_GRANT");
      }
      const grantId = await verifyGrant(
        device.profile_id,
        grant,
        signed.wallet_signature
      );
      device.grant = {
        ...grant,
        wallet: lower(grant.wallet),
        device_key: device.device_key,
      };
      device.grant_id = lower(grantId);
      device.wallet_signature = lower(signed.wallet_signature);
      device.grant_message = null;
      device.verified_via = "eoa";
      s.keyPackages.set(device.device_key, newPool());
      return device;
    },
    devicesOf(profileId) {
      return [...s.devices.values()].filter((d) => d.profile_id === profileId);
    },
    /** false: a server from before device approval (see the header). */
    setPqEnabled(enabled) {
      s.pqEnabled = enabled;
    },
    /** D258(b) cutoff (ms), or null for none. */
    setPqCutoff(cutoffAt) {
      s.pqCutoffAt = cutoffAt;
    },
    /** E2EE_PQ_WALLET_RESET: true lets a wallet enrolment replace the current one. */
    setPqWalletReset(enabled) {
      s.pqWalletReset = enabled;
    },
    /** SLH-DSA verifier for grants: (publicKey, message, signature) => Promise<boolean>. */
    setPqVerify(verify) {
      s.pqVerify = verify;
    },
    /** true: a claim body with an unknown field is refused (400), as Joi does. */
    setStrictClaimFields(strict) {
      s.strictClaimFields = strict;
    },
  };
}

// ---------------------------------------------------------------------------
// E2eeApiClient adapter for Jest
// ---------------------------------------------------------------------------

function apiError(status, body) {
  const error = new Error(
    body && body.error ? String(body.error) : `HTTP ${status}`
  );
  error.name = "E2eeApiError";
  error.status = status;
  error.code = body && typeof body.code === "string" ? body.code : null;
  error.currentEpoch =
    body && typeof body.current_epoch === "number" ? body.current_epoch : null;
  error.reason = body && typeof body.reason === "string" ? body.reason : null;
  return error;
}

function createFakeApiClient(ds, profileId) {
  const call = async (method, path, body, query) => {
    const response = await ds.handle(method, path, { profileId, body, query });
    if (response.status >= 400) {
      throw apiError(response.status, response.body);
    }
    return response.body;
  };
  const enc = encodeURIComponent;
  return {
    getMe: () => call("GET", "e2ee/me"),
    registerDevice: (body) => call("POST", "e2ee/devices", body),
    registerLoginGrantDevice: (body) =>
      call("POST", "e2ee/devices/login-grant", body),
    getDevice: (key) => call("GET", `e2ee/devices/${enc(key)}`),
    getProfileDevices: (pid, ciphersuite) =>
      call(
        "GET",
        `e2ee/profiles/${enc(pid)}/devices`,
        undefined,
        ciphersuite === undefined
          ? undefined
          : { ciphersuite: String(ciphersuite) }
      ),
    renameDevice: (key, name) =>
      call("POST", `e2ee/devices/${enc(key)}/label`, { label: name }),
    revokeDevice: (key, body) =>
      call("POST", `e2ee/devices/${enc(key)}/revoke`, body),
    uploadKeyPackages: (key, body) =>
      call("POST", `e2ee/devices/${enc(key)}/key-packages`, body),
    // As lib/e2ee/api-client.ts: the engine decides `pq_aware`.
    claimKeyPackages: (body) => call("POST", "e2ee/key-packages/claim", body),
    checkEligibility: (body) => call("POST", "e2ee/eligibility", body),
    createGroup: (body) => call("POST", "e2ee/groups", body),
    getGroup: (g, deviceKey) =>
      call("GET", `e2ee/groups/${enc(g)}`, undefined, {
        device_key: deviceKey,
      }),
    submitEntry: (g, body) =>
      call("POST", `e2ee/groups/${enc(g)}/entries`, body),
    getLog: (g, query) =>
      call("GET", `e2ee/groups/${enc(g)}/log`, undefined, {
        device_key: query.deviceKey,
        after_seq: String(query.afterSeq),
        limit: String(query.limit || 100),
      }),
    sendMessage: (g, body) =>
      call("POST", `e2ee/groups/${enc(g)}/messages`, body),
    repairRoster: (g, body) =>
      call("POST", `e2ee/groups/${enc(g)}/roster`, body),
    getWelcomes: (key) => call("GET", `e2ee/devices/${enc(key)}/welcomes`),
    ackWelcome: async (key, wid) => {
      await call(
        "POST",
        `e2ee/devices/${enc(key)}/welcomes/${enc(wid)}/ack`,
        {}
      );
    },
    getDeviceGroups: (key) => call("GET", `e2ee/devices/${enc(key)}/groups`),
    getDeviceInboxStatus: (key) =>
      call("GET", `e2ee/devices/${enc(key)}/inbox-status`),
    createBlob: (body) => call("POST", "e2ee/blobs", body),
    putBlobChunk: (blob, index, body) =>
      call("PUT", `e2ee/blobs/${enc(blob)}/chunks/${index}`, body),
    completeBlob: (blob) =>
      call("POST", `e2ee/blobs/${enc(blob)}/complete`, {}),
    getBlobChunk: (blob, index, deviceKey) =>
      call("GET", `e2ee/blobs/${enc(blob)}/chunks/${index}`, undefined, {
        device_key: deviceKey,
      }),
    report: (body) => call("POST", "e2ee/reports", body),
    announcePqApprovalKey: (key, body) =>
      call("POST", `e2ee/devices/${enc(key)}/pq-key`, body),
    getPqFirstEnrolment: (key) =>
      call("GET", "e2ee/pq/first-enrolment", undefined, { device_key: key }),
    requestPqFirstEnrolment: (body) =>
      call("POST", "e2ee/pq/first-enrolment", body),
    actOnPqFirstEnrolment: (body) =>
      call("POST", "e2ee/pq/first-enrolment/actions", body),
    createPqEnrolment: (body) => call("POST", "e2ee/pq/enrolments", body),
    createPqGrant: (body) => call("POST", "e2ee/pq/grants", body),
    getProfilePq: (pid) => call("GET", `e2ee/profiles/${enc(pid)}/pq`),
  };
}

module.exports = {
  createFakeDeliveryService,
  createFakeApiClient,
  verifyEd25519,
  entryDigest,
  rosterDigest,
  revokeDigest,
  messageDigest,
  grantTypedData,
  grantStatement,
};
