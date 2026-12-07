import type { ApiE2eeMe, ApiE2eePqEnrolment } from "../api-types";
import type { PqKeyChange } from "../pq/key-change";
import type { StoredPqPin, StoredTrust } from "../records";
import { checkpoint, type EngineContext } from "./context";
import { RetryableError } from "./errors";
import type { PqEvaluation } from "./pq-state";

/**
 * Who is trusted under which post-quantum enrolment (D258(b), contract
 * section 5 with v1.2 section 10): server support and the cutoff, the pins
 * in the trust record (`StoredTrust.pqPins`), key changes (section 9) and
 * the verdict for one device. trust.ts maps verdicts to device trust; pq.ts
 * runs the flows on top.
 *
 * - The first enrolment seen for a person is pinned by itself when it is no
 *   reset and predates the cutoff; any other waits for the user's accept,
 *   and so does a server enrolment that differs from the pin (the pin
 *   stays until then).
 * - A pinned person's device is trusted only when approved under the pin; a
 *   person with no enrolment keeps today's rules until the cutoff and is
 *   refused after it.
 */

const NEEDS_ACCEPT = "needs-accept";

export type PqVerdict =
  | { readonly kind: "not-enrolled" }
  | { readonly kind: "pinned"; readonly approved: boolean }
  | {
      readonly kind: typeof NEEDS_ACCEPT;
      readonly reason: "late" | "replaced";
    };

export const lower = (value: string): string => value.toLowerCase();

// ---------------------------------------------------------------------------
// Server support and the cutoff
// ---------------------------------------------------------------------------

/** This run's GET /e2ee/me carried the pq fields. */
export const pqAvailable = (ctx: EngineContext): boolean =>
  ctx.pq.server !== null && ctx.pq.server !== undefined;

/** Takes the pq fields of a GET /e2ee/me answer (absent: an older server). */
export function notePqServer(ctx: EngineContext, me: ApiE2eeMe): void {
  const previous = ctx.pq.server;
  const present =
    me.pq_cutoff_at !== undefined || me.pq_enrolment_id !== undefined;
  if (!present) {
    ctx.pq.server = null;
    if (previous) {
      ctx.pq.clear();
    }
    return;
  }
  const enrolmentId =
    typeof me.pq_enrolment_id === "string" ? lower(me.pq_enrolment_id) : null;
  ctx.pq.server = { cutoffAt: me.pq_cutoff_at ?? null, enrolmentId };
  if (previous?.enrolmentId !== enrolmentId) {
    ctx.pq.invalidate(ctx.profileId);
  }
}

/** The cutoff: the person's record's, else this profile's /e2ee/me. */
export const cutoffOf = (
  ctx: EngineContext,
  evaluation: PqEvaluation | null
): number | null =>
  evaluation?.profile.cutoff_at ?? ctx.pq.server?.cutoffAt ?? null;

/** The cutoff has passed for `profileId` (judged from the cached record). */
export function pqCutoffPassed(ctx: EngineContext, profileId: string): boolean {
  const cutoff = cutoffOf(ctx, ctx.pq.snapshot(profileId));
  return cutoff !== null && ctx.now() >= cutoff;
}

// ---------------------------------------------------------------------------
// Pins (contract 5, points 1 and 2) and key changes (section 9)
// ---------------------------------------------------------------------------

const emptyTrust = (): StoredTrust => ({
  wallets: {},
  approved: [],
  ignored: [],
  ownWallets: [],
});

const pqPinOf = (ctx: EngineContext, profileId: string): StoredPqPin | null =>
  ctx.device?.trust?.pqPins?.[profileId] ?? null;

const seenOf = (ctx: EngineContext, profileId: string): string | null =>
  ctx.device?.trust?.pqSeen?.[profileId] ?? null;

const pinMatches = (pin: StoredPqPin, enrolment: ApiE2eePqEnrolment) =>
  pin.enrolmentId === lower(enrolment.id) &&
  pin.rootKeyHash === lower(enrolment.root_key_hash);

/**
 * Hands a key change to the engine's reporter (pq.ts reportPqKeyChange)
 * after the current task, so the notices may queue work of their own.
 */
function noteKeyChange(
  ctx: EngineContext,
  profileId: string,
  kind: PqKeyChange["kind"],
  enrolment: ApiE2eePqEnrolment
): void {
  const change: PqKeyChange = {
    profileId,
    kind,
    enrolmentId: lower(enrolment.id),
    rootKeyHash: lower(enrolment.root_key_hash),
    at: enrolment.created_at,
  };
  void ctx.tasks.track(
    Promise.resolve()
      .then(() => ctx.pq.reportKeyChange(change))
      .catch(() => undefined)
  );
}

/**
 * Saves a change of the trust record with the device (no WASM export). The
 * change is applied before any await, so concurrent callers see each
 * other's writes.
 */
async function updateTrust(
  ctx: EngineContext,
  change: (trust: StoredTrust) => StoredTrust
): Promise<void> {
  const device = ctx.device;
  if (!device) {
    return;
  }
  device.trust = change(device.trust ?? emptyTrust());
  await checkpoint(ctx, { device, skipWasm: true });
  ctx.store.touch();
}

/** First sight pins by itself: no reset, created before the cutoff. */
function autoPinnable(ctx: EngineContext, evaluation: PqEvaluation): boolean {
  const enrolment = evaluation.enrolment;
  const cutoff = cutoffOf(ctx, evaluation);
  return (
    enrolment !== null &&
    enrolment.reset_of === null &&
    (cutoff === null || enrolment.created_at < cutoff)
  );
}

/**
 * Pins `enrolment` for the person. A first pin is reported as "enrolled";
 * replacing another pin as "replaced", unless that enrolment was reported
 * already.
 */
export async function pinEnrolment(
  ctx: EngineContext,
  profileId: string,
  enrolment: ApiE2eePqEnrolment
): Promise<void> {
  const previous = pqPinOf(ctx, profileId);
  if (!ctx.device || (previous && pinMatches(previous, enrolment))) {
    return;
  }
  const id = lower(enrolment.id);
  const reported = seenOf(ctx, profileId) === id;
  const pin: StoredPqPin = {
    enrolmentId: id,
    rootKeyHash: lower(enrolment.root_key_hash),
  };
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqPins: { ...trust.pqPins, [profileId]: pin },
    pqSeen: { ...trust.pqSeen, [profileId]: id },
  }));
  if (!reported) {
    noteKeyChange(
      ctx,
      profileId,
      previous ? "replaced" : "enrolled",
      enrolment
    );
  }
}

/**
 * Contract 5 points 1 and 2 on a fresh record: pins a first enrolment that
 * may be pinned by itself, and reports once a server enrolment that differs
 * from the pin (which stays until the user accepts the new one).
 */
export async function applyPinRules(
  ctx: EngineContext,
  evaluation: PqEvaluation
): Promise<void> {
  const enrolment = evaluation.enrolment;
  if (ctx.device?.registered !== true || enrolment === null) {
    return;
  }
  const profileId = evaluation.profileId;
  const pin = pqPinOf(ctx, profileId);
  if (pin === null) {
    if (autoPinnable(ctx, evaluation)) {
      await pinEnrolment(ctx, profileId, enrolment);
    }
    return;
  }
  const id = lower(enrolment.id);
  if (pinMatches(pin, enrolment) || seenOf(ctx, profileId) === id) {
    return;
  }
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqSeen: { ...trust.pqSeen, [profileId]: id },
  }));
  noteKeyChange(ctx, profileId, "replaced", enrolment);
}

// ---------------------------------------------------------------------------
// Verdicts (contract 5)
// ---------------------------------------------------------------------------

/**
 * The rule for one device of the evaluated person. A pinned person whose
 * record no longer shows a usable enrolment approves nothing (fails closed).
 */
export function verdictOf(
  ctx: EngineContext,
  evaluation: PqEvaluation,
  deviceKey: string
): PqVerdict {
  const pin = pqPinOf(ctx, evaluation.profileId);
  const enrolment = evaluation.enrolment;
  const approved = (): boolean =>
    evaluation.validity.approved.has(lower(deviceKey));
  if (pin !== null) {
    if (enrolment === null) {
      return { kind: "pinned", approved: false };
    }
    return pinMatches(pin, enrolment)
      ? { kind: "pinned", approved: approved() }
      : { kind: NEEDS_ACCEPT, reason: "replaced" };
  }
  if (enrolment === null) {
    return { kind: "not-enrolled" };
  }
  return autoPinnable(ctx, evaluation)
    ? { kind: "pinned", approved: approved() }
    : { kind: NEEDS_ACCEPT, reason: "late" };
}

/**
 * The verdict for a device after reading its owner's record (and pinning a
 * first enrolment). Null: today's rules apply (no device approval on this
 * server). Before this run's first /e2ee/me, a person with a pin waits
 * (RetryableError) rather than fall back to today's rules.
 */
export async function pqVerdict(
  ctx: EngineContext,
  profileId: string,
  deviceKey: string
): Promise<PqVerdict | null> {
  const server = ctx.pq.server;
  if (server === null) {
    return null;
  }
  if (server === undefined) {
    if (pqPinOf(ctx, profileId) !== null) {
      throw new RetryableError("post-quantum state not known yet");
    }
    return null;
  }
  const evaluation = await ctx.pq.evaluate(profileId);
  await applyPinRules(ctx, evaluation);
  return verdictOf(ctx, evaluation, deviceKey);
}

/**
 * The same rule from the cached record only (no I/O). Null without a
 * record yet: callers fall back to today's rules (display only).
 */
export function pqSnapshotVerdict(
  ctx: EngineContext,
  profileId: string,
  deviceKey: string
): PqVerdict | null {
  if (!pqAvailable(ctx)) {
    return null;
  }
  const evaluation = ctx.pq.snapshot(profileId);
  return evaluation === null ? null : verdictOf(ctx, evaluation, deviceKey);
}

export const approvedNow = (verdict: PqVerdict | null): boolean =>
  verdict?.kind === "pinned" && verdict.approved;

/**
 * Whether this device may revoke one of the profile's devices: on an
 * enrolled profile an unapproved device never revokes an approved one
 * (contract v1.2 section 10.4).
 */
export function pqMayRevoke(ctx: EngineContext, deviceKey: string): boolean {
  const own = ctx.device?.deviceKey;
  const target = lower(deviceKey);
  if (own === undefined || target === own) {
    return true;
  }
  return (
    !approvedNow(pqSnapshotVerdict(ctx, ctx.profileId, target)) ||
    approvedNow(pqSnapshotVerdict(ctx, ctx.profileId, own))
  );
}
