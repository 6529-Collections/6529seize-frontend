import { asE2eeApiError } from "../api-errors";
import type { ApiE2eePqEnrolment } from "../api-types";
import { compareAscii, digestBytes } from "../digests";
import { loadOrCreateApprovalKey } from "../pq/approval-key";
import type { PqKeyChange } from "../pq/key-change";
import type { PqCallOptions } from "../pq/signer";
import {
  announcementDigest,
  approvalCode,
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  enrolmentId as enrolmentIdOf,
  matchApprovalCode,
  PQ_MAX_ENROLMENT_DEVICES,
  pqPublicKeyOf,
  rootSeedFromRecoverySecret,
  ZERO32,
  type PqPublicKey,
} from "../pq/records";
import type {
  E2eePqEnrolResult,
  E2eePqKeyChange,
  E2eePqPendingDevice,
  E2eePqProgress,
  E2eePqState,
} from "../types";
import { requireDevice, requireMls, type EngineContext } from "./context";
import {
  E2EE_SIGNATURE_REJECTED,
  E2eeError,
  isE2eeSignatureRejection,
} from "./errors";
import { recordPqKeyChangeNotices } from "./notices";
import {
  applyPinRules,
  approvedNow,
  cutoffOf,
  ignorePqKeyChange,
  isIgnoredPqKey,
  lower,
  pinEnrolment,
  pqAvailable,
  verdictOf,
} from "./pq-pins";
import {
  backgroundSigning,
  namesNoKey,
  postGrant,
  pqRequestError,
  registeredSuites,
  renewApprovals,
  resumeReauthorization,
  setSigningWaits,
  signerRole,
  suitesOf,
  withOwnSeed,
} from "./pq-signing";
import type { PqEvaluation } from "./pq-state";

/**
 * Post-quantum device approval in the engine (D258(b), contract v1.1
 * sections 1-5, 8 and 9, with v1.2 section 10 and v1.3 section 11). Who is
 * trusted under which enrolment lives in pq-pins.ts, and the signing of
 * approvals with this device's key in pq-signing.ts; this module runs the
 * device's own side:
 *
 * - Background (after each GET /e2ee/me): this device's approval key is
 *   made and announced (F1), the profile's own record is checked, approvals
 *   left over from an enrolment are signed (F2) and approvals of the
 *   profile's devices are renewed in their last 14 days (F7, 11.4). The
 *   signing runs only in the signing worker; without one it waits for the
 *   user (`finishPqSigning`, 11.8).
 * - Flows: enrolment (F2), approving another device with its code (F4, and
 *   binding a key later, 11.5), approving this device with the recovery
 *   code (F5) and accepting or ignoring a new key (F6, 11.7), plus the state
 *   snapshot the UI reads.
 *
 * Nothing here runs on a server whose /e2ee/me has no pq fields. Seeds and
 * secrets never reach an error or a log line.
 */

/** Hooks the enrolment needs from the engine. */
interface PqEnrolHooks {
  /** The engine's revoke path (signed revocation, list refresh, maintenance). */
  readonly revokeDevice: (deviceKey: string) => Promise<void>;
  /** GET /e2ee/me and what follows it. */
  readonly refreshMe: () => Promise<void>;
}

const RECOVERY_SECRET_BYTES = 32;

const touch = (ctx: EngineContext): void => {
  ctx.store.touch();
};

/**
 * Hands a key change to the chat notices (contract section 9) and resolves
 * with whether they took it; only a change they took is remembered as
 * reported (pq-pins.ts). Called at most once per change and run, outside
 * the engine queue.
 */
export function reportPqKeyChange(
  ctx: EngineContext,
  change: PqKeyChange
): Promise<boolean> {
  return ctx.queue.run(async () => {
    if (ctx.disposed || !ctx.device?.registered) {
      return false;
    }
    await recordPqKeyChangeNotices(ctx, change);
    return !ctx.disposed;
  });
}

// ---------------------------------------------------------------------------
// This device's approval key (F1)
// ---------------------------------------------------------------------------

/**
 * This device's approval key, made, stored and announced when needed (F1).
 * Null when the server lists another key for this device (announcements
 * are write-once): the server's stays and this device cannot approve. The
 * pass's `background` call derives the key only in the signing worker;
 * without one the key waits for `finishPqSigning` (signingWaits).
 */
async function ensureApprovalKey(
  ctx: EngineContext,
  options: PqCallOptions = {}
): Promise<PqPublicKey | null> {
  const deviceKey = requireDevice(ctx).deviceKey;
  let own = ctx.pq.ownKey;
  if (own === null) {
    const key = await loadOrCreateApprovalKey(
      ctx.pq.approvalKeyStore(),
      ctx.pq.signer(),
      ctx.profileId,
      deviceKey,
      options
    );
    key.seed.fill(0);
    own = { publicKey: key.publicKey, keyHash: key.keyHash };
    ctx.pq.ownKey = own;
  }
  const listed = ctx.directory.cached(deviceKey)?.approval_public_key ?? null;
  if (listed === null) {
    await announce(ctx, deviceKey, own);
  } else {
    setKeyState(ctx, lower(listed) === own.publicKey);
  }
  return ctx.pq.keyState === "announced" ? own : null;
}

async function announce(
  ctx: EngineContext,
  deviceKey: string,
  own: PqPublicKey
): Promise<void> {
  const signature = requireMls(ctx).signDigest(
    digestBytes(announcementDigest(deviceKey, own.keyHash))
  );
  try {
    const record = await ctx.api.announcePqApprovalKey(deviceKey, {
      approval_public_key: own.publicKey,
      signature,
    });
    ctx.directory.seed([record]);
    setKeyState(ctx, lower(record.approval_public_key ?? "") === own.publicKey);
  } catch (error) {
    const apiError = asE2eeApiError(error);
    if (apiError?.status !== 409 || apiError.code !== "E2EE_PQ_CONFLICT") {
      throw error;
    }
    // Another key was announced first (another tab with other storage):
    // the server keeps it, so this device cannot approve.
    ctx.directory.invalidateDevice(deviceKey);
    setKeyState(ctx, false);
  }
}

function setKeyState(ctx: EngineContext, ours: boolean): void {
  const next = ours ? "announced" : "conflict";
  if (next === "conflict" && ctx.pq.keyState !== "conflict") {
    console.warn(
      "E2EE: the server lists another approval key for this device; it keeps that key and this device cannot approve devices"
    );
  }
  if (ctx.pq.keyState !== next) {
    ctx.pq.keyState = next;
    touch(ctx);
  }
}

/** Runs `use` with the root key of a recovery secret, wiped afterwards. */
async function withRootSeed<T>(
  ctx: EngineContext,
  recoverySecret: Uint8Array,
  task: (seed: Uint8Array, root: PqPublicKey) => Promise<T>
): Promise<T> {
  if (recoverySecret.length !== RECOVERY_SECRET_BYTES) {
    throw new E2eeError("E2EE_INVALID_INPUT", "recoverySecret");
  }
  const signer = ctx.pq.signer();
  const seed = await rootSeedFromRecoverySecret(signer, recoverySecret);
  try {
    return await task(seed, await pqPublicKeyOf(signer, seed));
  } finally {
    seed.fill(0);
  }
}

// ---------------------------------------------------------------------------
// Background
// ---------------------------------------------------------------------------

/** Reads a person's record again and applies the pin rules; never throws. */
export async function refreshPqProfile(
  ctx: EngineContext,
  profileId: string
): Promise<void> {
  if (!pqAvailable(ctx) || ctx.device?.registered !== true) {
    return;
  }
  try {
    await applyPinRules(ctx, await ctx.pq.evaluate(profileId));
    touch(ctx);
  } catch {
    // Read again on the next change or maintenance pass.
  }
}

async function pqPass(ctx: EngineContext): Promise<void> {
  const steps: (() => Promise<unknown>)[] = [
    () => ensureApprovalKey(ctx, { background: true }),
    () => refreshPqProfile(ctx, ctx.profileId),
    // While an enrolment runs here, it signs these itself.
    () => (ctx.pq.enrolling ? Promise.resolve() : backgroundSigning(ctx)),
  ];
  for (const step of steps) {
    if (ctx.disposed || !pqAvailable(ctx) || ctx.device?.registered !== true) {
      return;
    }
    try {
      await step();
    } catch {
      // Each step is retried on the next pass (after the next /e2ee/me).
    }
  }
  touch(ctx);
}

/** Another pass was asked for while one ran (read after the awaits). */
const passAgain = (ctx: EngineContext): boolean =>
  ctx.pq.backgroundAgain && !ctx.disposed && pqAvailable(ctx);

/**
 * The background pass after each GET /e2ee/me (F1, own record, F2 resume,
 * F7), single-flight: a call during a pass runs one more pass after it.
 * `afterPass` runs after each pass (the engine re-reads its device list).
 * Never throws.
 */
export function runPqBackground(
  ctx: EngineContext,
  afterPass: () => Promise<void>
): Promise<void> {
  if (!pqAvailable(ctx) || ctx.device?.registered !== true || ctx.disposed) {
    return Promise.resolve();
  }
  if (ctx.pq.background) {
    ctx.pq.backgroundAgain = true;
    return ctx.pq.background;
  }
  const run = (async () => {
    do {
      ctx.pq.backgroundAgain = false;
      await pqPass(ctx);
      await afterPass().catch(() => undefined);
    } while (passAgain(ctx));
  })().finally(() => {
    ctx.pq.background = null;
  });
  ctx.pq.background = run;
  return run;
}

// ---------------------------------------------------------------------------
// Flows
// ---------------------------------------------------------------------------

function requirePq(ctx: EngineContext): void {
  requireDevice(ctx);
  if (!pqAvailable(ctx)) {
    throw new E2eeError("E2EE_PQ_UNAVAILABLE");
  }
}

/** The user gave up on the wallet step: a late answer is discarded. */
function throwIfCancelled(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw new E2eeError(E2EE_SIGNATURE_REJECTED);
  }
}

async function signWithWallet(
  ctx: EngineContext,
  typedData: ReturnType<typeof buildEnrolmentTypedData>
): Promise<string> {
  try {
    return lower(await ctx.options.signTypedData(typedData));
  } catch (error) {
    throw new E2eeError(
      isE2eeSignatureRejection(error)
        ? E2EE_SIGNATURE_REJECTED
        : "E2EE_SIGNATURE_FAILED",
      undefined,
      { cause: error }
    );
  }
}

/** The kept set: active own devices, this one always included, at most 10. */
function keptDevices(
  ctx: EngineContext,
  deviceKey: string,
  keepDeviceKeys: readonly string[],
  confirmed: ReadonlySet<string>
): { keep: string[]; revoke: string[] } {
  const active = ctx.ownDevices
    .filter((device) => device.revoked_at === null)
    .map((device) => lower(device.device_key));
  // A newly listed device was neither kept nor unchecked by the user.
  // Ask for a fresh confirmation before signing or revoking anything.
  if (
    active.length !== confirmed.size ||
    active.some((key) => !confirmed.has(key))
  ) {
    throw new E2eeError("E2EE_INVALID_INPUT", "confirmedDeviceKeys");
  }
  const keep = new Set([deviceKey, ...keepDeviceKeys.map(lower)]);
  if (keep.size > PQ_MAX_ENROLMENT_DEVICES) {
    throw new E2eeError("E2EE_INVALID_INPUT", "keepDeviceKeys.count");
  }
  if ([...keep].some((key) => !active.includes(key))) {
    throw new E2eeError("E2EE_INVALID_INPUT", "keepDeviceKeys");
  }
  return {
    keep: [...keep],
    revoke: active.filter((key) => !keep.has(key)),
  };
}

/**
 * F2: turns on post-quantum protection for this profile (see
 * E2eeEngine.enrolPq), signed by this device's own wallet. The enrolling
 * device pins its own enrolment once the server's answer is the record the
 * wallet signed. The devices not kept are revoked at the end, after the
 * approvals.
 */
export async function enrolPq(
  ctx: EngineContext,
  input: {
    readonly recoverySecret: Uint8Array;
    readonly expectedBackupId?: string | undefined;
    readonly onStored?: ((id: string) => void) | undefined;
    readonly keepDeviceKeys: readonly string[];
    readonly confirmedDeviceKeys?: readonly string[] | undefined;
    readonly onProgress?: ((progress: E2eePqProgress) => void) | undefined;
    readonly signal?: AbortSignal | undefined;
  },
  hooks: PqEnrolHooks
): Promise<E2eePqEnrolResult> {
  requirePq(ctx);
  if (input.recoverySecret.length !== RECOVERY_SECRET_BYTES) {
    throw new E2eeError("E2EE_INVALID_INPUT", "recoverySecret");
  }
  const confirmed = new Set(
    input.confirmedDeviceKeys?.map(lower) ??
      ctx.ownDevices
        .filter((device) => device.revoked_at === null)
        .map((device) => lower(device.device_key))
  );
  await hooks.refreshMe();
  requirePq(ctx);
  const device = requireDevice(ctx);
  // The dialog only creates a first enrolment. Never offer a wallet reset
  // when another device has already established this profile's root.
  if (
    input.expectedBackupId !== undefined &&
    (ctx.pq.server?.enrolmentId ||
      device.trust?.pqPins?.[ctx.profileId] ||
      device.trust?.pqSeen?.[ctx.profileId])
  ) {
    throw new E2eeError("E2EE_PQ_ALREADY_ENROLLED");
  }
  // Contract v1.6: the enrolment is signed by this device's own wallet, the
  // one its grant carries (contacts who saw this device pinned it; others
  // may not have, and accept the key by hand). Another wallet of the profile
  // may be one no contact and no other device of the profile ever pinned.
  if (walletToConnect(ctx) !== null) {
    throw new E2eeError("E2EE_PQ_OTHER_WALLET");
  }
  const deviceKey = device.deviceKey;
  const control = await ensureApprovalKey(ctx);
  if (control === null) {
    throw new E2eeError("E2EE_PQ_NO_APPROVAL_KEY");
  }
  const { keep, revoke } = keptDevices(
    ctx,
    deviceKey,
    input.keepDeviceKeys,
    confirmed
  );
  throwIfCancelled(input.signal);
  ctx.pq.enrolling = true;
  let id: string;
  let refused: number;
  try {
    const rootKeyHash = await withRootSeed(
      ctx,
      input.recoverySecret,
      (_seed, root) => Promise.resolve(root.keyHash)
    );
    const { fields, deviceKeys } = buildEnrolmentFields({
      wallet: ctx.options.wallet,
      profile: ctx.profileId,
      rootKeyHash,
      controlKeyHash: control.keyHash,
      deviceKeys: keep,
      issuedAtSeconds: Math.floor(ctx.now() / 1000),
    });
    const walletSignature = await signWithWallet(
      ctx,
      buildEnrolmentTypedData(fields)
    );
    throwIfCancelled(input.signal);
    let enrolment: ApiE2eePqEnrolment;
    try {
      enrolment = await ctx.api.createPqEnrolment({
        ...(input.expectedBackupId === undefined
          ? {}
          : { expected_backup_id: input.expectedBackupId }),
        enrolment: fields,
        device_keys: deviceKeys,
        wallet_signature: walletSignature,
      });
    } catch (error) {
      throw pqRequestError(error);
    }
    // Pinned only as signed: the server's record must be this enrolment.
    if (
      lower(enrolment.id) !== enrolmentIdOf(fields) ||
      lower(enrolment.root_key_hash) !== rootKeyHash
    ) {
      throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
    }
    await pinEnrolment(ctx, ctx.profileId, enrolment);
    ctx.pq.server = {
      cutoffAt: ctx.pq.server?.cutoffAt ?? null,
      enrolmentId: lower(enrolment.id),
    };
    ctx.pq.invalidate(ctx.profileId);
    id = lower(enrolment.id);
    input.onStored?.(id);
    // This device's own grant first: it binds the control key (v1.2).
    ({ refused } = await resumeReauthorization(ctx, {
      background: false,
      onProgress: input.onProgress,
    }));
  } finally {
    ctx.pq.enrolling = false;
    ctx.pq.invalidate(ctx.profileId);
    await refreshPqProfile(ctx, ctx.profileId);
  }
  // The devices left out of the confirmed set (and expired ones) go once
  // this device is approved under the enrolment: nothing is revoked when
  // the wallet prompt is declined, and after a reset an unapproved device
  // could not revoke one approved under the old enrolment (v1.2 section
  // 10.4).
  let revoked = 0;
  for (const target of revoke) {
    // Re-authorization can stop early if a concurrent request changes the
    // record. A skipped grant must never authorize removing another device.
    const own = await ctx.pq.evaluate(ctx.profileId, 0);
    if (
      !pqAvailable(ctx) ||
      own.enrolment?.id !== id ||
      !approvedNow(verdictOf(ctx, own, deviceKey)) ||
      signerRole(ctx, own) !== "bound"
    ) {
      throw new E2eeError("E2EE_PQ_CANNOT_APPROVE");
    }
    await hooks.revokeDevice(target);
    revoked += 1;
  }
  return { enrolmentId: id, revoked, refused };
}

/** The profile's own record, read now, with this device's verdict on it. */
async function ownRecord(
  ctx: EngineContext
): Promise<{ own: PqEvaluation; enrolment: ApiE2eePqEnrolment }> {
  const own = await ctx.pq.evaluate(ctx.profileId, 0);
  await applyPinRules(ctx, own);
  const verdict = verdictOf(ctx, own, requireDevice(ctx).deviceKey);
  if (own.enrolment === null || verdict.kind === "not-enrolled") {
    throw new E2eeError("E2EE_PQ_NOT_ENROLLED");
  }
  if (verdict.kind === "needs-accept") {
    throw new E2eeError("E2EE_PQ_NEEDS_ACCEPT");
  }
  return { own, enrolment: own.enrolment };
}

/**
 * Devices of this profile a code may approve: active ones with a verified
 * announced key, either waiting for approval or approved under a grant that
 * names no approval key yet (v1.3 section 11.5).
 */
function codeCandidates(
  own: PqEvaluation,
  deviceKey: string
): { deviceKey: string; approvalKeyHash: string }[] {
  return own.profile.devices
    .filter((device) => device.revoked_at === null)
    .map((device) => lower(device.device_key))
    .filter(
      (key) =>
        key !== deviceKey &&
        own.announced.has(key) &&
        (!own.validity.approved.has(key) || namesNoKey(own, key))
    )
    .map((key) => ({
      deviceKey: key,
      approvalKeyHash: own.announced.get(key) ?? ZERO32,
    }));
}

/**
 * F4: approves the one own device whose code was typed, with this device's
 * bound approval key; the grant names that device's announced key.
 * Resolves with its device key.
 */
export async function approveOwnDevice(
  ctx: EngineContext,
  code: string
): Promise<string> {
  requirePq(ctx);
  const deviceKey = requireDevice(ctx).deviceKey;
  const ownKey = await ensureApprovalKey(ctx);
  const { own, enrolment } = await ownRecord(ctx);
  if (ownKey === null || signerRole(ctx, own) !== "bound") {
    throw new E2eeError("E2EE_PQ_CANNOT_APPROVE");
  }
  const match = matchApprovalCode(code, codeCandidates(own, deviceKey));
  const suites = match ? await suitesOf(ctx, match.deviceKey) : null;
  if (match === null || suites === null) {
    throw new E2eeError("E2EE_PQ_CODE_NO_MATCH");
  }
  await withOwnSeed(ctx, {}, (seed) =>
    postGrant(ctx, seed, {
      enrolmentId: enrolment.id,
      deviceKey: match.deviceKey,
      approvalKeyHash: match.approvalKeyHash,
      ciphersuites: suites,
      signerKeyHash: ownKey.keyHash,
    })
  );
  ctx.pq.invalidate(ctx.profileId);
  await refreshPqProfile(ctx, ctx.profileId);
  return match.deviceKey;
}

/**
 * F5: approves this device with the root key of the recovery secret. The
 * secret proves the root, so it also accepts the profile's current
 * enrolment on this device when that was waiting for an accept.
 */
export async function approveThisDeviceWithRecoveryCode(
  ctx: EngineContext,
  recoverySecret: Uint8Array
): Promise<void> {
  requirePq(ctx);
  const device = requireDevice(ctx);
  const own = await ctx.pq.evaluate(ctx.profileId, 0);
  const enrolment = own.enrolment;
  if (enrolment === null) {
    throw new E2eeError("E2EE_PQ_NOT_ENROLLED");
  }
  // This device's key, when announced, becomes an approval key with it.
  const ownKey = await ensureApprovalKey(ctx).catch(() => null);
  await withRootSeed(ctx, recoverySecret, async (seed, root) => {
    if (root.keyHash !== lower(enrolment.root_key_hash)) {
      throw new E2eeError("E2EE_PQ_WRONG_RECOVERY_CODE");
    }
    await pinEnrolment(ctx, ctx.profileId, enrolment);
    await postGrant(ctx, seed, {
      enrolmentId: enrolment.id,
      deviceKey: device.deviceKey,
      approvalKeyHash: ownKey?.keyHash ?? ZERO32,
      ciphersuites: registeredSuites(device.grant),
      signerKeyHash: root.keyHash,
    });
  });
  ctx.pq.invalidate(ctx.profileId);
  await refreshPqProfile(ctx, ctx.profileId);
}

/**
 * F6 with v1.3 section 11.7: pins the person's enrolment the user saw. The
 * server's current one must still be `enrolmentId`.
 */
export async function acceptPqKey(
  ctx: EngineContext,
  profileId: string,
  enrolmentId: string
): Promise<void> {
  requirePq(ctx);
  const evaluation = await ctx.pq.evaluate(profileId, 0);
  const enrolment = evaluation.enrolment;
  if (enrolment === null) {
    throw new E2eeError("E2EE_PQ_NOT_ENROLLED");
  }
  if (lower(enrolment.id) !== lower(enrolmentId)) {
    throw new E2eeError("E2EE_PQ_KEY_CHANGED");
  }
  await pinEnrolment(ctx, profileId, enrolment);
  touch(ctx);
}

/** "Ignore" on a person's new key: see E2eeEngine.ignorePqKey. */
export async function ignorePqKey(
  ctx: EngineContext,
  profileId: string,
  enrolmentId: string
): Promise<void> {
  requirePq(ctx);
  await ignorePqKeyChange(ctx, profileId, enrolmentId);
  ctx.store.dropUntrustedReason(profileId, "pq-new-key");
}

/**
 * The signing that waited for the user because the signing worker can't
 * run here (`signingWaits`), now, in the page: this device's approval key
 * first when the pass could not make it.
 */
export async function finishPqSigning(ctx: EngineContext): Promise<void> {
  requirePq(ctx);
  await ensureApprovalKey(ctx);
  await resumeReauthorization(ctx, { background: false });
  await renewApprovals(ctx, false);
  setSigningWaits(ctx, false);
}

// ---------------------------------------------------------------------------
// State snapshot
// ---------------------------------------------------------------------------

const UNAVAILABLE_STATE: E2eePqState = {
  available: false,
  enrolled: false,
  enrolmentId: null,
  cutoffAt: null,
  checked: false,
  thisDevice: {
    approved: false,
    canApprove: false,
    approvalCode: null,
    needsKeyBinding: false,
    walletToConnect: null,
  },
  pendingOwnDevices: [],
  unboundOwnDevices: [],
  reauthorization: null,
  signingWaits: false,
  needsAccept: [],
  ownKeyChange: null,
};

const platformOf = (platform: string): E2eePqPendingDevice["platform"] =>
  platform === "desktop" || platform === "phone" ? platform : "web";

/** Other active devices of this profile that `include` picks. */
function ownDevicesWhere(
  ctx: EngineContext,
  include: (deviceKey: string) => boolean
): E2eePqPendingDevice[] {
  const deviceKey = ctx.device?.deviceKey;
  return ctx.ownDevices
    .filter(
      (device) =>
        device.revoked_at === null &&
        lower(device.device_key) !== deviceKey &&
        include(lower(device.device_key))
    )
    .map((device) => ({
      deviceKey: lower(device.device_key),
      label: device.label,
      platform: platformOf(device.platform),
      createdAt: device.created_at,
    }));
}

/** This device's own wallet while another wallet is connected, else null. */
function walletToConnect(ctx: EngineContext): string | null {
  const own = ctx.device ? lower(ctx.device.grant.wallet) : null;
  return own !== null && own !== lower(ctx.options.wallet) ? own : null;
}

function needsAccept(ctx: EngineContext): E2eePqKeyChange[] {
  const out: E2eePqKeyChange[] = [];
  for (const profileId of ctx.pq.cachedProfiles().sort(compareAscii)) {
    const evaluation = ctx.pq.snapshot(profileId);
    const enrolment = evaluation?.enrolment ?? null;
    const verdict = evaluation ? verdictOf(ctx, evaluation, "") : null;
    if (
      verdict?.kind === "needs-accept" &&
      enrolment !== null &&
      (profileId === ctx.profileId || !isIgnoredPqKey(ctx, profileId))
    ) {
      out.push({
        profileId,
        reason: verdict.reason,
        enrolmentId: lower(enrolment.id),
      });
    }
  }
  return out;
}

function computePqState(ctx: EngineContext): E2eePqState {
  const server = ctx.pq.server;
  if (server === null || server === undefined) {
    return UNAVAILABLE_STATE;
  }
  // Keep the last known enrolment visible while awaiting a fresh record,
  // but never offer approval controls from a stale or invalidated result.
  const cached = ctx.pq.snapshot(ctx.profileId);
  const own = ctx.pq.isFresh(ctx.profileId) ? cached : null;
  const deviceKey = ctx.device?.deviceKey ?? null;
  const enrolment = cached?.enrolment ?? null;
  const enrolmentId = enrolment
    ? lower(enrolment.id)
    : (server.enrolmentId ??
      ctx.device?.trust?.pqPins?.[ctx.profileId]?.enrolmentId ??
      null);
  const verdict =
    own !== null && deviceKey !== null ? verdictOf(ctx, own, deviceKey) : null;
  const pinned = own !== null && verdict?.kind === "pinned";
  const ownKey = ctx.pq.ownKey;
  const canApprove = pinned && signerRole(ctx, own) === "bound";
  const accepts = needsAccept(ctx);
  return {
    available: true,
    enrolled: enrolmentId !== null,
    enrolmentId,
    cutoffAt: cutoffOf(ctx, own),
    checked: verdict !== null,
    thisDevice: {
      approved: approvedNow(verdict),
      canApprove,
      approvalCode:
        deviceKey !== null && ownKey !== null && ctx.pq.keyState === "announced"
          ? approvalCode(deviceKey, ownKey.keyHash)
          : null,
      needsKeyBinding:
        approvedNow(verdict) &&
        own !== null &&
        deviceKey !== null &&
        own.announced.has(deviceKey) &&
        namesNoKey(own, deviceKey),
      walletToConnect: walletToConnect(ctx),
    },
    pendingOwnDevices: pinned
      ? ownDevicesWhere(ctx, (key) => !own.validity.approved.has(key))
      : [],
    unboundOwnDevices: canApprove
      ? ownDevicesWhere(
          ctx,
          (key) =>
            own.validity.approved.has(key) &&
            own.announced.has(key) &&
            namesNoKey(own, key)
        )
      : [],
    reauthorization: ctx.pq.reauthorization
      ? { ...ctx.pq.reauthorization }
      : null,
    signingWaits: ctx.pq.signingWaits,
    needsAccept: accepts,
    ownKeyChange:
      accepts.find((item) => item.profileId === ctx.profileId) ?? null,
  };
}

/**
 * This profile's post-quantum state. The same object is returned until
 * something in it changes (stable for useSyncExternalStore).
 */
export function pqStateOf(ctx: EngineContext): E2eePqState {
  const state = computePqState(ctx);
  const signature = JSON.stringify(state);
  const cached = ctx.pq.stateCache;
  if (cached?.signature === signature) {
    return cached.state;
  }
  ctx.pq.stateCache = { signature, state };
  return state;
}
