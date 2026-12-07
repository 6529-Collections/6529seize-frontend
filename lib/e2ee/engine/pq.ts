import { asE2eeApiError } from "../api-errors";
import type {
  ApiE2eeDeviceGrant,
  ApiE2eePqEnrolment,
  ApiE2eePqGrant,
} from "../api-types";
import { digestBytes } from "../digests";
import {
  loadApprovalKey,
  loadOrCreateApprovalKey,
} from "../pq/approval-key-store";
import type { PqKeyChange } from "../pq/key-change";
import {
  announcementDigest,
  approvalCode,
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  buildKeyGrantFields,
  matchApprovalCode,
  PQ_MAX_ENROLMENT_DEVICES,
  PQ_RENEWAL_WINDOW_SECONDS,
  pqPublicKeyOf,
  rootSeedFromRecoverySecret,
  signKeyGrant,
  ZERO32,
  type PqPublicKey,
} from "../pq/records";
import type {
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
import {
  applyPinRules,
  approvedNow,
  cutoffOf,
  lower,
  pinEnrolment,
  pqAvailable,
  verdictOf,
} from "./pq-pins";
import type { PqEvaluation } from "./pq-state";

/**
 * Post-quantum device approval in the engine (D258(b), contract v1.1
 * sections 1-5, 8 and 9, with v1.2 section 10). Who is trusted under which
 * enrolment lives in pq-pins.ts; this module runs the device's own side:
 *
 * - Background (after each GET /e2ee/me): this device's approval key is
 *   made and announced (F1), the profile's own record is checked, approvals
 *   left over from an enrolment are signed (F2) and this device's own
 *   approval is renewed in its last 14 days (F7).
 * - Flows: enrolment (F2), approving another device with its code (F4),
 *   approving this device with the recovery code (F5) and accepting a new
 *   key (F6), plus the state snapshot the UI reads.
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
 * Hands a key change to the chat notices (contract section 9). Called once
 * per change, outside the engine queue (pq-pins.ts detects them).
 */
export function reportPqKeyChange(
  _ctx: EngineContext,
  _change: PqKeyChange
): Promise<void> {
  // 6529seize-frontend#5285's recordPqKeyChangeNotices (lib/e2ee/engine/notices.ts) is called here once that PR is on main.
  return Promise.resolve();
}

// ---------------------------------------------------------------------------
// This device's approval key (F1)
// ---------------------------------------------------------------------------

/**
 * This device's approval key, made, stored and announced when needed (F1).
 * Null when the server lists another key for this device (announcements
 * are write-once): the server's stays and this device cannot approve.
 */
async function ensureApprovalKey(
  ctx: EngineContext
): Promise<PqPublicKey | null> {
  const deviceKey = requireDevice(ctx).deviceKey;
  const key = await loadOrCreateApprovalKey(
    ctx.pq.approvalKeyStore(),
    ctx.pq.signer(),
    ctx.profileId,
    deviceKey
  );
  key.seed.fill(0);
  const own: PqPublicKey = { publicKey: key.publicKey, keyHash: key.keyHash };
  ctx.pq.ownKey = own;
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

/**
 * How this device's approval key stands in K: "bound" to this device (it
 * may approve others), the "unbound-control" key (it may sign only its own
 * binding grant, v1.2 section 10.1), or null.
 */
function signerRole(
  ctx: EngineContext,
  evaluation: PqEvaluation
): "bound" | "unbound-control" | null {
  const own = ctx.pq.ownKey;
  const deviceKey = ctx.device?.deviceKey;
  if (
    own === null ||
    deviceKey === undefined ||
    ctx.pq.keyState !== "announced" ||
    evaluation.enrolment === null
  ) {
    return null;
  }
  const entry = evaluation.validity.keys.get(own.keyHash);
  if (entry?.deviceKey === deviceKey) {
    return "bound";
  }
  return entry?.role === "control" && entry.deviceKey === null
    ? "unbound-control"
    : null;
}

/** Runs `use` with this device's approval-key seed, wiped afterwards. */
async function withOwnSeed<T>(
  ctx: EngineContext,
  task: (seed: Uint8Array) => Promise<T>
): Promise<T> {
  const key = await loadApprovalKey(
    ctx.pq.approvalKeyStore(),
    ctx.pq.signer(),
    ctx.profileId,
    requireDevice(ctx).deviceKey
  );
  if (key === null) {
    throw new E2eeError("E2EE_PQ_NO_APPROVAL_KEY");
  }
  try {
    return await task(key.seed);
  } finally {
    key.seed.fill(0);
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
// Grants
// ---------------------------------------------------------------------------

/** The suites a device registered with its wallet grant (contract 2.2). */
const registeredSuites = (grant: ApiE2eeDeviceGrant): number[] =>
  grant.version === 2 && grant.ciphersuites
    ? [...grant.ciphersuites]
    : [grant.ciphersuite];

/** Engine errors for the server's post-quantum refusals. */
function pqRequestError(error: unknown): unknown {
  const apiError = asE2eeApiError(error);
  if (apiError?.code === "E2EE_PQ_CONFLICT") {
    if (apiError.reason === "enrolled") {
      return new E2eeError("E2EE_PQ_ALREADY_ENROLLED", undefined, {
        cause: error,
      });
    }
    if (apiError.reason === "reset_blocked") {
      return new E2eeError("E2EE_PQ_RESET_BLOCKED", undefined, {
        cause: error,
      });
    }
  }
  if (
    apiError?.code === "E2EE_BAD_PQ_ENROLMENT" ||
    apiError?.code === "E2EE_BAD_PQ_GRANT"
  ) {
    return new E2eeError("E2EE_PQ_REFUSED", apiError.reason ?? apiError.code, {
      cause: error,
    });
  }
  return error;
}

interface GrantInput {
  readonly enrolmentId: string;
  readonly deviceKey: string;
  readonly approvalKeyHash: string;
  readonly ciphersuites: readonly number[];
  readonly signerKeyHash: string;
}

/** Signs a KeyGrant v3 with `seed` (about two seconds) and stores it. */
async function postGrant(
  ctx: EngineContext,
  seed: Uint8Array,
  input: GrantInput
): Promise<ApiE2eePqGrant> {
  const fields = buildKeyGrantFields({
    profile: ctx.profileId,
    enrolment: input.enrolmentId,
    deviceKey: input.deviceKey,
    approvalKeyHash: input.approvalKeyHash,
    ciphersuites: input.ciphersuites,
    issuedAtSeconds: Math.floor(ctx.now() / 1000),
    signerKeyHash: input.signerKeyHash,
  });
  const request = await signKeyGrant(ctx.pq.signer(), seed, fields);
  try {
    return await ctx.api.createPqGrant(request);
  } catch (error) {
    throw pqRequestError(error);
  }
}

/** A device's registered suites from its record; null when it is gone. */
async function suitesOf(
  ctx: EngineContext,
  deviceKey: string
): Promise<number[] | null> {
  if (deviceKey === ctx.device?.deviceKey) {
    return registeredSuites(ctx.device.grant);
  }
  const record = await ctx.directory.getDevice(deviceKey, 0);
  return record?.revoked_at === null ? registeredSuites(record.grant) : null;
}

const isRefusal = (error: unknown): boolean =>
  error instanceof E2eeError && error.code === "E2EE_PQ_REFUSED";

/**
 * F2, resumable: signs a grant with this device's approval key for each
 * device of the enrolment's confirmed set that is active and has no valid
 * grant yet, this device first (with the unbound control key that is the
 * only grant it may sign). Another device's grant names its announced key
 * when the announcement verifies, else ZERO32. A grant the server refuses
 * is skipped; anything else stops the run for a later pass.
 */
async function resumeReauthorization(
  ctx: EngineContext,
  onProgress?: (progress: E2eePqProgress) => void
): Promise<void> {
  const own = await ctx.pq.evaluate(ctx.profileId, 0);
  const deviceKey = ctx.device?.deviceKey;
  const enrolment = own.enrolment;
  const ownKey = ctx.pq.ownKey;
  const role = signerRole(ctx, own);
  if (
    !enrolment ||
    !deviceKey ||
    !ownKey ||
    role === null ||
    verdictOf(ctx, own, deviceKey).kind !== "pinned"
  ) {
    return;
  }
  const active = new Set(
    own.profile.devices
      .filter((device) => device.revoked_at === null)
      .map((device) => lower(device.device_key))
  );
  const pending = enrolment.device_keys
    .map(lower)
    .filter(
      (key) => active.has(key) && !own.validity.latestValidGrants.has(key)
    );
  const ordered = [
    ...pending.filter((key) => key === deviceKey),
    ...pending.filter((key) => key !== deviceKey),
  ];
  if (
    ordered.length === 0 ||
    (role === "unbound-control" && ordered[0] !== deviceKey)
  ) {
    return;
  }
  const progress = { done: 0, total: ordered.length };
  const report = (): void => {
    ctx.pq.reauthorization = { ...progress };
    onProgress?.({ ...progress });
    touch(ctx);
  };
  report();
  try {
    await withOwnSeed(ctx, async (seed) => {
      for (const key of ordered) {
        const suites = await suitesOf(ctx, key);
        if (suites !== null) {
          await postGrant(ctx, seed, {
            enrolmentId: enrolment.id,
            deviceKey: key,
            approvalKeyHash:
              key === deviceKey
                ? ownKey.keyHash
                : (own.announced.get(key) ?? ZERO32),
            ciphersuites: suites,
            signerKeyHash: ownKey.keyHash,
          }).catch((error: unknown) => {
            if (!isRefusal(error)) {
              throw error;
            }
          });
        }
        progress.done += 1;
        report();
      }
    });
  } finally {
    ctx.pq.reauthorization = null;
    ctx.pq.invalidate(ctx.profileId);
    touch(ctx);
  }
}

/** F7: this device re-signs its own approval in its last 14 days. */
async function renewOwnApproval(ctx: EngineContext): Promise<void> {
  const own = await ctx.pq.evaluate(ctx.profileId);
  const deviceKey = ctx.device?.deviceKey;
  const ownKey = ctx.pq.ownKey;
  if (!deviceKey || !ownKey || !own.enrolment) {
    return;
  }
  const latest = own.validity.latestValidGrants.get(deviceKey);
  if (
    signerRole(ctx, own) !== "bound" ||
    latest === undefined ||
    latest.expires_at - Math.floor(ctx.now() / 1000) > PQ_RENEWAL_WINDOW_SECONDS
  ) {
    return;
  }
  const enrolmentId = own.enrolment.id;
  await withOwnSeed(ctx, (seed) =>
    postGrant(ctx, seed, {
      enrolmentId,
      deviceKey,
      approvalKeyHash: ownKey.keyHash,
      ciphersuites: registeredSuites(requireDevice(ctx).grant),
      signerKeyHash: ownKey.keyHash,
    })
  );
  ctx.pq.invalidate(ctx.profileId);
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
    () => ensureApprovalKey(ctx),
    () => refreshPqProfile(ctx, ctx.profileId),
    // While an enrolment runs here, it signs these itself.
    () => (ctx.pq.enrolling ? Promise.resolve() : resumeReauthorization(ctx)),
    () => (ctx.pq.enrolling ? Promise.resolve() : renewOwnApproval(ctx)),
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
  keepDeviceKeys: readonly string[]
): { keep: string[]; revoke: string[] } {
  const active = ctx.ownDevices
    .filter((device) => device.revoked_at === null)
    .map((device) => lower(device.device_key));
  const keep = new Set([deviceKey, ...keepDeviceKeys.map(lower)]);
  if (
    keep.size > PQ_MAX_ENROLMENT_DEVICES ||
    [...keep].some((key) => !active.includes(key))
  ) {
    throw new E2eeError("E2EE_INVALID_INPUT", "keepDeviceKeys");
  }
  return {
    keep: [...keep],
    revoke: active.filter((key) => !keep.has(key)),
  };
}

/**
 * F2: turns on post-quantum protection for this profile (see
 * E2eeEngine.enrolPq). The enrolling device pins its own enrolment. The
 * devices not kept are revoked at the end, after the approvals.
 */
export async function enrolPq(
  ctx: EngineContext,
  input: {
    readonly recoverySecret: Uint8Array;
    readonly keepDeviceKeys: readonly string[];
    readonly onProgress?: ((progress: E2eePqProgress) => void) | undefined;
  },
  hooks: PqEnrolHooks
): Promise<string> {
  requirePq(ctx);
  if (input.recoverySecret.length !== RECOVERY_SECRET_BYTES) {
    throw new E2eeError("E2EE_INVALID_INPUT", "recoverySecret");
  }
  await hooks.refreshMe();
  requirePq(ctx);
  const deviceKey = requireDevice(ctx).deviceKey;
  const control = await ensureApprovalKey(ctx);
  if (control === null) {
    throw new E2eeError("E2EE_PQ_NO_APPROVAL_KEY");
  }
  const { keep, revoke } = keptDevices(ctx, deviceKey, input.keepDeviceKeys);
  ctx.pq.enrolling = true;
  let id: string;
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
    let enrolment: ApiE2eePqEnrolment;
    try {
      enrolment = await ctx.api.createPqEnrolment({
        enrolment: fields,
        device_keys: deviceKeys,
        wallet_signature: walletSignature,
      });
    } catch (error) {
      throw pqRequestError(error);
    }
    await pinEnrolment(ctx, ctx.profileId, enrolment);
    ctx.pq.server = {
      cutoffAt: ctx.pq.server?.cutoffAt ?? null,
      enrolmentId: lower(enrolment.id),
    };
    ctx.pq.invalidate(ctx.profileId);
    id = lower(enrolment.id);
    // This device's own grant first: it binds the control key (v1.2).
    await resumeReauthorization(ctx, input.onProgress);
  } finally {
    ctx.pq.enrolling = false;
    ctx.pq.invalidate(ctx.profileId);
    await refreshPqProfile(ctx, ctx.profileId);
  }
  // The devices left out of the confirmed set go once this device is
  // approved under the enrolment: nothing is revoked when the wallet
  // prompt is declined, and after a reset an unapproved device could not
  // revoke one approved under the old enrolment (v1.2 section 10.4).
  for (const target of revoke) {
    await hooks.revokeDevice(target);
  }
  return id;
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
 * F4: approves the one pending own device whose code was typed, with this
 * device's bound approval key. Resolves with its device key.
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
  const candidates = own.profile.devices
    .filter((device) => device.revoked_at === null)
    .map((device) => lower(device.device_key))
    .filter(
      (key) =>
        key !== deviceKey &&
        !own.validity.approved.has(key) &&
        own.announced.has(key)
    )
    .map((key) => ({
      deviceKey: key,
      approvalKeyHash: own.announced.get(key) ?? ZERO32,
    }));
  const match = matchApprovalCode(code, candidates);
  const suites = match ? await suitesOf(ctx, match.deviceKey) : null;
  if (match === null || suites === null) {
    throw new E2eeError("E2EE_PQ_CODE_NO_MATCH");
  }
  await withOwnSeed(ctx, (seed) =>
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

/** F6: pins the person's current enrolment ("Verify the new key"). */
export async function acceptPqKey(
  ctx: EngineContext,
  profileId: string
): Promise<void> {
  requirePq(ctx);
  const evaluation = await ctx.pq.evaluate(profileId, 0);
  if (evaluation.enrolment === null) {
    throw new E2eeError("E2EE_PQ_NOT_ENROLLED");
  }
  await pinEnrolment(ctx, profileId, evaluation.enrolment);
  touch(ctx);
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
  thisDevice: { approved: false, canApprove: false, approvalCode: null },
  pendingOwnDevices: [],
  reauthorization: null,
  needsAccept: [],
};

const platformOf = (platform: string): E2eePqPendingDevice["platform"] =>
  platform === "desktop" || platform === "phone" ? platform : "web";

function pendingOwnDevices(
  ctx: EngineContext,
  own: PqEvaluation
): E2eePqPendingDevice[] {
  const deviceKey = ctx.device?.deviceKey;
  return ctx.ownDevices
    .filter(
      (device) =>
        device.revoked_at === null &&
        lower(device.device_key) !== deviceKey &&
        !own.validity.approved.has(lower(device.device_key))
    )
    .map((device) => ({
      deviceKey: lower(device.device_key),
      label: device.label,
      platform: platformOf(device.platform),
      createdAt: device.created_at,
    }));
}

function needsAccept(ctx: EngineContext): E2eePqState["needsAccept"] {
  const out: E2eePqState["needsAccept"] = [];
  for (const profileId of ctx.pq.cachedProfiles().sort()) {
    const evaluation = ctx.pq.snapshot(profileId);
    const verdict = evaluation ? verdictOf(ctx, evaluation, "") : null;
    if (verdict?.kind === "needs-accept") {
      out.push({ profileId, reason: verdict.reason });
    }
  }
  return out;
}

function computePqState(ctx: EngineContext): E2eePqState {
  const server = ctx.pq.server;
  if (server === null || server === undefined) {
    return UNAVAILABLE_STATE;
  }
  const own = ctx.pq.snapshot(ctx.profileId);
  const deviceKey = ctx.device?.deviceKey ?? null;
  const enrolment = own?.enrolment ?? null;
  const enrolmentId = enrolment ? lower(enrolment.id) : server.enrolmentId;
  const verdict =
    own !== null && deviceKey !== null ? verdictOf(ctx, own, deviceKey) : null;
  const pinned = own !== null && verdict?.kind === "pinned";
  const ownKey = ctx.pq.ownKey;
  return {
    available: true,
    enrolled: enrolmentId !== null,
    enrolmentId,
    cutoffAt: cutoffOf(ctx, own),
    checked: verdict !== null,
    thisDevice: {
      approved: approvedNow(verdict),
      canApprove: pinned && signerRole(ctx, own) === "bound",
      approvalCode:
        deviceKey !== null && ownKey !== null && ctx.pq.keyState === "announced"
          ? approvalCode(deviceKey, ownKey.keyHash)
          : null,
    },
    pendingOwnDevices: pinned ? pendingOwnDevices(ctx, own) : [],
    reauthorization: ctx.pq.reauthorization
      ? { ...ctx.pq.reauthorization }
      : null,
    needsAccept: needsAccept(ctx),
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
