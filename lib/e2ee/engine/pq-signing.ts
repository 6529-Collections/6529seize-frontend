import { asE2eeApiError } from "../api-errors";
import type {
  ApiE2eeDeviceGrant,
  ApiE2eePqEnrolment,
  ApiE2eePqGrant,
} from "../api-types";
import { loadApprovalKey } from "../pq/approval-key-store";
import { PQ_NO_WORKER } from "../pq/protocol";
import {
  buildKeyGrantFields,
  PQ_RENEWAL_WINDOW_SECONDS,
  signKeyGrant,
  ZERO32,
  type PqPublicKey,
} from "../pq/records";
import type { PqCallOptions } from "../pq/signer";
import type { E2eePqProgress } from "../types";
import { requireDevice, type EngineContext } from "./context";
import { E2eeError } from "./errors";
import { lower, verdictOf } from "./pq-pins";
import type { PqEvaluation } from "./pq-state";

/**
 * Post-quantum approvals this device signs with its own approval key
 * (D258(b)): the rest of an enrolment (F2) and renewals (F7, v1.3 11.4),
 * in the signing worker when no one waits (11.8), with the grant helpers
 * the flows in pq.ts share.
 */

const BOUND = "bound";
const UNBOUND_CONTROL = "unbound-control";
type SignerRole = typeof BOUND | typeof UNBOUND_CONTROL;

const touch = (ctx: EngineContext): void => {
  ctx.store.touch();
};

/**
 * How this device's approval key stands in K: "bound" to this device (it
 * may approve others), the "unbound-control" key (it may sign only its own
 * binding grant, v1.2 section 10.1), or null.
 */
export function signerRole(
  ctx: EngineContext,
  evaluation: PqEvaluation
): SignerRole | null {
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
    return BOUND;
  }
  return entry?.role === "control" && entry.deviceKey === null
    ? UNBOUND_CONTROL
    : null;
}

/**
 * Runs `use` with this device's approval-key seed, wiped afterwards. A
 * `background` run loads the key only in the signing worker.
 */
export async function withOwnSeed<T>(
  ctx: EngineContext,
  options: PqCallOptions,
  task: (seed: Uint8Array) => Promise<T>
): Promise<T> {
  const key = await loadApprovalKey(
    ctx.pq.approvalKeyStore(),
    ctx.pq.signer(),
    ctx.profileId,
    requireDevice(ctx).deviceKey,
    options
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

// ---------------------------------------------------------------------------
// Grants
// ---------------------------------------------------------------------------

/** The suites a device registered with its wallet grant (contract 2.2). */
export const registeredSuites = (grant: ApiE2eeDeviceGrant): number[] =>
  grant.version === 2 && grant.ciphersuites
    ? [...grant.ciphersuites]
    : [grant.ciphersuite];

/** Engine errors for the server's post-quantum refusals. */
export function pqRequestError(error: unknown): unknown {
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

/**
 * Signs a KeyGrant v3 with `seed` (about two seconds) and stores it. A
 * `background` signature runs only in the signing worker.
 */
export async function postGrant(
  ctx: EngineContext,
  seed: Uint8Array,
  input: GrantInput,
  background = false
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
  const request = await signKeyGrant(ctx.pq.signer(), seed, fields, {
    background,
  });
  try {
    return await ctx.api.createPqGrant(request);
  } catch (error) {
    throw pqRequestError(error);
  }
}

/** A device's registered suites from its record; null when it is gone. */
export async function suitesOf(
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

const isNoWorker = (error: unknown): boolean =>
  error instanceof Error && error.message.startsWith(PQ_NO_WORKER);

/** The device's latest valid grant names no approval key (ZERO32). */
export const namesNoKey = (
  evaluation: PqEvaluation,
  deviceKey: string
): boolean =>
  lower(
    evaluation.validity.latestValidGrants.get(deviceKey)?.approval_key_hash ??
      ""
  ) === ZERO32;

interface SigningRun {
  readonly background: boolean;
  readonly onProgress?: ((progress: E2eePqProgress) => void) | undefined;
}

/** What a device needs to sign with its own approval key now. */
interface Signer {
  readonly deviceKey: string;
  readonly ownKey: PqPublicKey;
  readonly enrolment: ApiE2eePqEnrolment;
}

/**
 * This device as a signer under the profile's enrolment: its key in K
 * ("bound", or the "unbound-control" key) and the enrolment pinned here.
 */
function signerOf(
  ctx: EngineContext,
  own: PqEvaluation,
  roles: readonly SignerRole[]
): Signer | null {
  const deviceKey = ctx.device?.deviceKey;
  const ownKey = ctx.pq.ownKey;
  const role = signerRole(ctx, own);
  if (
    !own.enrolment ||
    !deviceKey ||
    !ownKey ||
    role === null ||
    !roles.includes(role) ||
    verdictOf(ctx, own, deviceKey).kind !== "pinned"
  ) {
    return null;
  }
  return { deviceKey, ownKey, enrolment: own.enrolment };
}

const refusalKey = (enrolmentId: string, deviceKey: string): string =>
  `${lower(enrolmentId)}:${deviceKey}`;

/** A renewal 6529.io refused in this run is not signed again either. */
const renewalKey = (enrolmentId: string, deviceKey: string): string =>
  `${refusalKey(enrolmentId, deviceKey)}:renewal`;

/**
 * In the background, a device other than the one that enrolled leaves the
 * first 10 minutes of the re-authorization to that one, so the devices
 * approved first do not all sign the rest as well.
 */
const RESUME_GRACE_MS = 10 * 60_000;

const leftToEnroller = (ctx: EngineContext, signer: Signer): boolean =>
  lower(signer.enrolment.control_key_hash) !== signer.ownKey.keyHash &&
  ctx.now() - signer.enrolment.created_at < RESUME_GRACE_MS;

/**
 * F2's devices still to sign: those of the enrolment's confirmed set that
 * are active and have no valid grant, this device first, leaving out the
 * ones 6529.io refused in this run. Empty when an unbound control key would
 * have to sign another device first (v1.2 section 10.1), and in the
 * background while the enrolling device has the run to itself.
 */
function reauthorizationTargets(
  ctx: EngineContext,
  own: PqEvaluation,
  signer: Signer,
  background: boolean
): string[] {
  if (background && leftToEnroller(ctx, signer)) {
    return [];
  }
  const active = new Set(
    own.profile.devices
      .filter((device) => device.revoked_at === null)
      .map((device) => lower(device.device_key))
  );
  const pending = signer.enrolment.device_keys
    .map(lower)
    .filter(
      (key) =>
        active.has(key) &&
        !own.validity.latestValidGrants.has(key) &&
        !ctx.pq.refusedGrants.has(refusalKey(signer.enrolment.id, key))
    );
  const ordered = [
    ...pending.filter((key) => key === signer.deviceKey),
    ...pending.filter((key) => key !== signer.deviceKey),
  ];
  const unbound = signerRole(ctx, own) === UNBOUND_CONTROL;
  return unbound && ordered[0] !== signer.deviceKey ? [] : ordered;
}

/**
 * Signs the re-authorization of `key` unless `current` shows a valid grant
 * for it already. "refused" when 6529.io refused it (not tried again in
 * this run); a refusal of this device's own grant throws
 * E2EE_PQ_SELF_REFUSED.
 */
async function reauthorizeOne(
  ctx: EngineContext,
  seed: Uint8Array,
  input: {
    readonly signer: Signer;
    readonly current: PqEvaluation;
    readonly key: string;
    readonly background: boolean;
  }
): Promise<"signed" | "skipped" | "refused"> {
  const { signer, current, key } = input;
  const suites = current.validity.latestValidGrants.has(key)
    ? null
    : await suitesOf(ctx, key);
  if (suites === null) {
    return "skipped";
  }
  const own = key === signer.deviceKey;
  try {
    await postGrant(
      ctx,
      seed,
      {
        enrolmentId: signer.enrolment.id,
        deviceKey: key,
        approvalKeyHash: own
          ? signer.ownKey.keyHash
          : (current.announced.get(key) ?? ZERO32),
        ciphersuites: suites,
        signerKeyHash: signer.ownKey.keyHash,
      },
      input.background
    );
    return "signed";
  } catch (error) {
    if (!isRefusal(error)) {
      throw error;
    }
    ctx.pq.refusedGrants.add(refusalKey(signer.enrolment.id, key));
    if (own) {
      throw new E2eeError(
        "E2EE_PQ_SELF_REFUSED",
        error instanceof Error ? error.message : undefined,
        { cause: error }
      );
    }
    return "refused";
  }
}

/**
 * F2, resumable: signs a grant with this device's approval key for each
 * device `reauthorizationTargets` names, this device first (with the
 * unbound control key that is the only grant it may sign). Another
 * device's grant names its announced key when the announcement verifies,
 * else ZERO32. The record is read again before each signature, so a device
 * a sibling approved meanwhile is skipped. A refusal of this device's own
 * grant stops the run (E2EE_PQ_SELF_REFUSED); another device's refusal is
 * counted and skipped. Either is not tried again in this run. Anything
 * else stops the run for a later pass.
 */
export async function resumeReauthorization(
  ctx: EngineContext,
  run: SigningRun
): Promise<{ refused: number }> {
  const own = await ctx.pq.evaluate(ctx.profileId, 0);
  const signer = signerOf(ctx, own, [BOUND, UNBOUND_CONTROL]);
  const ordered = signer
    ? reauthorizationTargets(ctx, own, signer, run.background)
    : [];
  if (signer === null || ordered.length === 0) {
    return { refused: 0 };
  }
  const progress = { done: 0, total: ordered.length };
  const report = (): void => {
    ctx.pq.reauthorization = { ...progress };
    run.onProgress?.({ ...progress });
    touch(ctx);
  };
  let refused = 0;
  report();
  try {
    await withOwnSeed(ctx, { background: run.background }, async (seed) => {
      let current = own;
      for (const key of ordered) {
        if (current.enrolment?.id !== signer.enrolment.id) {
          return;
        }
        const outcome = await reauthorizeOne(ctx, seed, {
          signer,
          current,
          key,
          background: run.background,
        });
        refused += outcome === "refused" ? 1 : 0;
        progress.done += 1;
        report();
        if (progress.done < ordered.length) {
          current = await ctx.pq.evaluate(ctx.profileId, 0);
        }
      }
    });
  } finally {
    ctx.pq.reauthorization = null;
    ctx.pq.invalidate(ctx.profileId);
    touch(ctx);
  }
  return { refused };
}

/**
 * Approved own devices whose latest grant ends within 14 days (F7). Any
 * device holding a bound approval key renews them (v1.3 section 11.4).
 */
function renewalsDue(ctx: EngineContext, evaluation: PqEvaluation): string[] {
  const nowSeconds = Math.floor(ctx.now() / 1000);
  const enrolmentId = evaluation.enrolment?.id ?? "";
  return [...evaluation.validity.approved].filter((deviceKey) => {
    const latest = evaluation.validity.latestValidGrants.get(deviceKey);
    return (
      latest !== undefined &&
      latest.expires_at - nowSeconds <= PQ_RENEWAL_WINDOW_SECONDS &&
      !ctx.pq.refusedGrants.has(renewalKey(enrolmentId, deviceKey))
    );
  });
}

/**
 * F7 and v1.3 section 11.4: with this device's bound approval key, renews
 * each approved own device's grant in its last 14 days, naming the same
 * approval key (a ZERO32 grant stays ZERO32). The record is read again
 * before each signature, so a grant a sibling renewed meanwhile is left.
 */
export async function renewApprovals(
  ctx: EngineContext,
  background: boolean
): Promise<void> {
  const own = await ctx.pq.evaluate(ctx.profileId);
  const signer = signerOf(ctx, own, [BOUND]);
  if (signer === null || renewalsDue(ctx, own).length === 0) {
    return;
  }
  const { ownKey, enrolment } = signer;
  await withOwnSeed(ctx, { background }, async (seed) => {
    for (const key of renewalsDue(ctx, own)) {
      const fresh = await ctx.pq.evaluate(ctx.profileId, 0);
      if (signerOf(ctx, fresh, [BOUND])?.enrolment.id !== enrolment.id) {
        return;
      }
      const latest = fresh.validity.latestValidGrants.get(key);
      const suites =
        latest && renewalsDue(ctx, fresh).includes(key)
          ? await suitesOf(ctx, key)
          : null;
      if (latest && suites !== null) {
        await postGrant(
          ctx,
          seed,
          {
            enrolmentId: enrolment.id,
            deviceKey: key,
            approvalKeyHash: lower(latest.approval_key_hash),
            ciphersuites: suites,
            signerKeyHash: ownKey.keyHash,
          },
          background
        ).catch((error: unknown) => {
          if (!isRefusal(error)) {
            throw error;
          }
          ctx.pq.refusedGrants.add(renewalKey(enrolment.id, key));
        });
      }
    }
  });
  ctx.pq.invalidate(ctx.profileId);
}

/**
 * Whether this device has approvals to sign now (F2 rest, renewals), or
 * still lacks its approval key under the profile's enrolment: the pass makes
 * the key only in the signing worker (ensureApprovalKey), and without one it
 * waits with the signing.
 */
async function signingDue(ctx: EngineContext): Promise<boolean> {
  const own = await ctx.pq.evaluate(ctx.profileId);
  if (ctx.pq.ownKey === null && own.enrolment !== null) {
    return true;
  }
  const signer = signerOf(ctx, own, [BOUND, UNBOUND_CONTROL]);
  if (signer === null) {
    return false;
  }
  return (
    reauthorizationTargets(ctx, own, signer, true).length > 0 ||
    (signerRole(ctx, own) === BOUND && renewalsDue(ctx, own).length > 0)
  );
}

/**
 * The signing a pass may do without the user: the rest of an enrolment
 * (F2) and renewals (F7, 11.4), only in the signing worker. Without one
 * they, and this device's approval key, wait for `finishPqSigning` (v1.3
 * section 11.8).
 */
export async function backgroundSigning(ctx: EngineContext): Promise<void> {
  if (!(await signingDue(ctx))) {
    setSigningWaits(ctx, false);
    return;
  }
  if (!(await ctx.pq.signer().canSignInBackground())) {
    setSigningWaits(ctx, true);
    return;
  }
  try {
    await resumeReauthorization(ctx, { background: true });
    await renewApprovals(ctx, true);
    setSigningWaits(ctx, false);
  } catch (error) {
    if (!isNoWorker(error)) {
      throw error;
    }
    setSigningWaits(ctx, true);
  }
}

export function setSigningWaits(ctx: EngineContext, waits: boolean): void {
  if (ctx.pq.signingWaits !== waits) {
    ctx.pq.signingWaits = waits;
    touch(ctx);
  }
}
