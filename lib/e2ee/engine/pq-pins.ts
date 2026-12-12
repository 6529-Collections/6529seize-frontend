import type { ApiE2eeMe, ApiE2eePqEnrolment } from "../api-types";
import type { PqKeyChange } from "../pq/key-change";
import type { StoredPqPin, StoredTrust } from "../records";
import { checkpoint, type EngineContext } from "./context";
import { RetryableError } from "./errors";
import type { PqEvaluation } from "./pq-state";
import { emptyTrust, isFirstSightWallet } from "./wallet-pins";

/**
 * Who is trusted under which post-quantum enrolment (D258(b), contract
 * section 5 with v1.2 section 10 and v1.3 section 11): server support and
 * the cutoff, the pins in the trust record (`StoredTrust.pqPins`), key
 * changes (section 9) and the verdict for one device. trust.ts maps
 * verdicts to device trust; pq.ts runs the flows on top.
 *
 * - The first enrolment seen for a person is pinned by itself when it is no
 *   reset and predates the cutoff; any other waits for the user's accept,
 *   and so does a server enrolment that differs from the pin (the pin
 *   stays until then).
 * - A pinned person's device is trusted only when approved under the pin; a
 *   person with no enrolment keeps today's rules until the cutoff and is
 *   refused after it. An enrolment whose wallet signature fails here makes
 *   its person approve nothing.
 * - Without the server's post-quantum answer in this run (an older or
 *   rolled-back server, or GET /e2ee/me not answered yet) nothing falls back
 *   to wallets for a pinned person, and the last cutoff this device saw
 *   still counts for everyone else (11.2, 11.3).
 */

const NEEDS_ACCEPT = "needs-accept";

/** Why a person's enrolment waits for the user's accept (types.ts E2eePqKeyChange). */
type PqAcceptReason = "late" | "replaced" | "wallet";

export type PqVerdict =
  | { readonly kind: "not-enrolled" }
  | { readonly kind: "pinned"; readonly approved: boolean }
  | {
      readonly kind: typeof NEEDS_ACCEPT;
      readonly reason: PqAcceptReason;
    };

export const lower = (value: string): string => value.toLowerCase();

const UNAPPROVED: PqVerdict = { kind: "pinned", approved: false };
const NOT_ENROLLED: PqVerdict = { kind: "not-enrolled" };

// ---------------------------------------------------------------------------
// Trust record
// ---------------------------------------------------------------------------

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

const pqPinOf = (ctx: EngineContext, profileId: string): StoredPqPin | null =>
  ctx.device?.trust?.pqPins?.[profileId] ?? null;

const seenOf = (ctx: EngineContext, profileId: string): string | null =>
  ctx.device?.trust?.pqSeen?.[profileId] ?? null;

const pinMatches = (pin: StoredPqPin, enrolment: ApiE2eePqEnrolment) =>
  pin.enrolmentId === lower(enrolment.id) &&
  pin.rootKeyHash === lower(enrolment.root_key_hash);

// ---------------------------------------------------------------------------
// Server support and the cutoff
// ---------------------------------------------------------------------------

/** A later date or a missing value cannot postpone an observed cutoff. */
function earliest(...values: (number | null | undefined)[]): number | null {
  let result: number | null = null;
  for (const value of values) {
    if (typeof value === "number" && Number.isSafeInteger(value)) {
      result = result === null ? value : Math.min(result, value);
    }
  }
  return result;
}

/** This run's GET /e2ee/me carried the pq fields. */
export const pqAvailable = (ctx: EngineContext): boolean =>
  ctx.pq.server !== null && ctx.pq.server !== undefined;

/**
 * Remembers with the trust record that this device saw the server's pq
 * fields, and the cutoff they named (v1.3 section 11.2).
 */
export async function rememberPqServer(
  ctx: EngineContext,
  cutoffAt: number | null
): Promise<void> {
  const trust = ctx.device?.trust;
  if (
    trust?.pqServerSeen === true &&
    (trust.pqLastCutoffAt ?? null) === earliest(trust.pqLastCutoffAt, cutoffAt)
  ) {
    return;
  }
  await updateTrust(ctx, (current) => ({
    ...current,
    pqServerSeen: true,
    pqLastCutoffAt: earliest(current.pqLastCutoffAt, cutoffAt),
  }));
}

/**
 * Takes the pq fields of a GET /e2ee/me answer. Absent fields (an older or
 * rolled-back server) drop the cached records; the pins, and what this
 * device remembers of the fields, stay.
 */
export async function notePqServer(
  ctx: EngineContext,
  me: ApiE2eeMe
): Promise<void> {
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
  const cutoffAt = earliest(
    me.pq_cutoff_at,
    previous?.cutoffAt,
    ctx.device?.trust?.pqLastCutoffAt
  );
  const enrolmentId =
    typeof me.pq_enrolment_id === "string" ? lower(me.pq_enrolment_id) : null;
  ctx.pq.server = { cutoffAt, enrolmentId };
  if (previous?.enrolmentId !== enrolmentId) {
    ctx.pq.invalidate(ctx.profileId);
  }
  await rememberPqServer(ctx, cutoffAt);
}

/** Keep the global and person-specific bounds across refresh and restart. */
export const cutoffOf = (
  ctx: EngineContext,
  evaluation: PqEvaluation | null,
  profileId = evaluation?.profileId ?? ctx.profileId
): number | null =>
  earliest(
    ctx.pq.server?.cutoffAt,
    ctx.device?.trust?.pqLastCutoffAt,
    ctx.device?.trust?.pqProfileCutoffs?.[profileId],
    evaluation?.profile.cutoff_at
  );

export async function rememberProfileCutoff(
  ctx: EngineContext,
  profileId: string,
  observed: number
): Promise<void> {
  const saved = ctx.device?.trust?.pqProfileCutoffs?.[profileId];
  const cutoff = earliest(saved, observed);
  if (cutoff === null || cutoff === saved) {
    return;
  }
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqProfileCutoffs: { ...trust.pqProfileCutoffs, [profileId]: cutoff },
  }));
}

/** The cutoff has passed for `profileId` (judged without I/O). */
export function pqCutoffPassed(ctx: EngineContext, profileId: string): boolean {
  const cutoff = cutoffOf(
    ctx,
    pqAvailable(ctx) ? ctx.pq.snapshot(profileId) : null,
    profileId
  );
  return cutoff !== null && ctx.now() >= cutoff;
}

// ---------------------------------------------------------------------------
// Pins (contract 5, points 1 and 2) and key changes (section 9)
// ---------------------------------------------------------------------------

/** Notes that the notices took the key change to `enrolmentId`. */
async function markSeen(
  ctx: EngineContext,
  profileId: string,
  enrolmentId: string
): Promise<void> {
  if (seenOf(ctx, profileId) === enrolmentId) {
    return;
  }
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqSeen: { ...trust.pqSeen, [profileId]: enrolmentId },
  }));
}

/**
 * Hands a key change to the engine's reporter (pq.ts reportPqKeyChange)
 * after the current task, so the notices may queue work of their own. Each
 * change goes out once per run; only a delivered one is remembered across
 * reloads (`pqSeen`), so one the notices could not take is offered again.
 */
function noteKeyChange(
  ctx: EngineContext,
  profileId: string,
  kind: PqKeyChange["kind"],
  enrolment: ApiE2eePqEnrolment
): void {
  const enrolmentId = lower(enrolment.id);
  if (
    seenOf(ctx, profileId) === enrolmentId ||
    !ctx.pq.claimReport(profileId, enrolmentId)
  ) {
    return;
  }
  const change: PqKeyChange = {
    profileId,
    kind,
    enrolmentId,
    rootKeyHash: lower(enrolment.root_key_hash),
    at: enrolment.created_at,
  };
  void ctx.tasks.track(
    Promise.resolve()
      .then(() => ctx.pq.reportKeyChange(change))
      .then((delivered) =>
        delivered ? markSeen(ctx, profileId, enrolmentId) : undefined
      )
      .catch(() => undefined)
  );
}

/**
 * Why a first sight of the person's enrolment can't pin by itself, or null
 * when it can: no reset ("replaced"), created before the cutoff ("late"),
 * and signed by a wallet the device rule trusts for the person ("wallet",
 * contract v1.6, `isFirstSightWallet`).
 */
function firstSightBlock(
  ctx: EngineContext,
  evaluation: PqEvaluation,
  enrolment: ApiE2eePqEnrolment
): PqAcceptReason | null {
  if (enrolment.reset_of !== null) {
    return "replaced";
  }
  const cutoff = cutoffOf(ctx, evaluation);
  if (cutoff !== null && enrolment.created_at >= cutoff) {
    return "late";
  }
  return isFirstSightWallet(ctx, evaluation.profileId, enrolment.wallet)
    ? null
    : "wallet";
}

/**
 * Pins `enrolment` for the person and reports the change: a first pin as
 * "enrolled", replacing another pin as "replaced".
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
  const pin: StoredPqPin = {
    ...(previous ? { replaced: true } : {}),
    enrolmentId: lower(enrolment.id),
    rootKeyHash: lower(enrolment.root_key_hash),
  };
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqPins: { ...trust.pqPins, [profileId]: pin },
  }));
  noteKeyChange(ctx, profileId, previous ? "replaced" : "enrolled", enrolment);
}

/**
 * Contract 5 points 1 and 2 on a fresh record: pins a first enrolment that
 * may be pinned by itself, and reports a server enrolment that differs from
 * the pin (which stays until the user accepts the new one).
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
    if (firstSightBlock(ctx, evaluation, enrolment) === null) {
      await pinEnrolment(ctx, profileId, enrolment);
    }
    return;
  }
  // A reload can interrupt delivery after the pin was saved. Retry the
  // same notice until the message and its receipt have both reached disk.
  const replaced = !pinMatches(pin, enrolment) || pin.replaced === true;
  noteKeyChange(ctx, profileId, replaced ? "replaced" : "enrolled", enrolment);
}

/**
 * A first sighting of another person (none of their wallets pinned here):
 * reads their record and applies the pin rules before their devices'
 * wallets are pinned, so their enrolment meets the "any wallet while none
 * is pinned" branch of the wallet rule whichever path sees them first
 * (contract v1.6). True when their wallets may be pinned now: judged, or
 * nothing to judge (a server without device approval, or a pin already
 * held). False when it must wait: this run's post-quantum answer has not
 * come yet, or the record can't be read now; their wallets then wait for a
 * later pass too.
 */
export async function judgeFirstSighting(
  ctx: EngineContext,
  profileId: string
): Promise<boolean> {
  if (
    profileId === ctx.profileId ||
    ctx.pq.server === null ||
    pqPinOf(ctx, profileId) !== null
  ) {
    return true;
  }
  if (!pqAvailable(ctx) || ctx.device?.registered !== true) {
    return false;
  }
  try {
    await applyPinRules(ctx, await ctx.pq.evaluate(profileId));
    return true;
  } catch (error) {
    if (error instanceof RetryableError) {
      return false;
    }
    throw error;
  }
}

/**
 * "Ignore" on a person's new key: their key change to `enrolmentId` stops
 * showing until their key changes again (`isIgnoredPqKey`).
 */
export async function ignorePqKeyChange(
  ctx: EngineContext,
  profileId: string,
  enrolmentId: string
): Promise<void> {
  await updateTrust(ctx, (trust) => ({
    ...trust,
    pqIgnored: { ...trust.pqIgnored, [profileId]: lower(enrolmentId) },
  }));
}

/** The person's current key change (from the cached record) was ignored. */
export function isIgnoredPqKey(ctx: EngineContext, profileId: string): boolean {
  const ignored = ctx.device?.trust?.pqIgnored?.[profileId];
  const current = ctx.pq.snapshot(profileId)?.enrolment?.id;
  return (
    ignored !== undefined && current !== undefined && lower(current) === ignored
  );
}

// ---------------------------------------------------------------------------
// Verdicts (contract 5, v1.3 section 11)
// ---------------------------------------------------------------------------

/**
 * The rule for one device of the evaluated person. A pinned person whose
 * record no longer shows a usable enrolment, and anyone whose listed
 * enrolment fails its wallet check here, approves nothing (fails closed).
 */
export function verdictOf(
  ctx: EngineContext,
  evaluation: PqEvaluation,
  deviceKey: string
): PqVerdict {
  if (evaluation.enrolmentRejected) {
    return UNAPPROVED;
  }
  const pin = pqPinOf(ctx, evaluation.profileId);
  const enrolment = evaluation.enrolment;
  // Judged now, not when the record was read: an approval ends when its
  // grant expires, even inside the cached record's lifetime.
  const approved = (): boolean => {
    const key = lower(deviceKey);
    const grant = evaluation.validity.latestValidGrants.get(key);
    return (
      evaluation.validity.approved.has(key) &&
      grant !== undefined &&
      grant.expires_at * 1000 > ctx.now()
    );
  };
  if (pin !== null) {
    if (enrolment === null) {
      return UNAPPROVED;
    }
    return pinMatches(pin, enrolment)
      ? { kind: "pinned", approved: approved() }
      : { kind: NEEDS_ACCEPT, reason: "replaced" };
  }
  if (enrolment === null) {
    return NOT_ENROLLED;
  }
  const blocked = firstSightBlock(ctx, evaluation, enrolment);
  return blocked === null
    ? { kind: "pinned", approved: approved() }
    : { kind: NEEDS_ACCEPT, reason: blocked };
}

/**
 * The rule without the person's record (v1.3 sections 11.2 and 11.3): a
 * pinned person approves nothing, anyone else counts as not enrolled (today's
 * rules until the cutoff this device goes by, refused after it).
 */
const verdictWithoutRecord = (
  ctx: EngineContext,
  profileId: string
): PqVerdict => (pqPinOf(ctx, profileId) === null ? NOT_ENROLLED : UNAPPROVED);

/** The verdict keeps the device out (trust.ts pqDeviceTrust agrees). */
const refuses = (
  ctx: EngineContext,
  profileId: string,
  verdict: PqVerdict
): boolean => verdict.kind !== "not-enrolled" || pqCutoffPassed(ctx, profileId);

/**
 * The verdict for a device after reading its owner's record (and pinning a
 * first enrolment). Without the server's post-quantum answer the record
 * rules above decide; before this run's first GET /e2ee/me a device they
 * would keep out waits (RetryableError) instead.
 */
export async function pqVerdict(
  ctx: EngineContext,
  profileId: string,
  deviceKey: string
): Promise<PqVerdict> {
  const server = ctx.pq.server;
  if (!server) {
    const verdict = verdictWithoutRecord(ctx, profileId);
    if (server === undefined && refuses(ctx, profileId, verdict)) {
      throw new RetryableError("post-quantum state not known yet");
    }
    return verdict;
  }
  const evaluation = await ctx.pq.evaluate(profileId);
  await applyPinRules(ctx, evaluation);
  return verdictOf(ctx, evaluation, deviceKey);
}

/**
 * Reads, in the background, the record of a person a no-I/O check had to
 * judge without a fresh one, at most once a minute per person, so later
 * checks (and the member list) see it. Only while the engine is ready: a
 * stopped engine (an unverified revocation, say) makes no reads by itself.
 */
function warmRecord(ctx: EngineContext, profileId: string): void {
  if (
    ctx.disposed ||
    ctx.store.status !== "ready" ||
    ctx.device?.registered !== true ||
    !ctx.pq.claimWarm(profileId)
  ) {
    return;
  }
  void ctx.tasks.track(
    ctx.pq
      .evaluate(profileId)
      .then((evaluation) => applyPinRules(ctx, evaluation))
      .then(() => ctx.store.touch())
      .catch(() => undefined)
  );
}

/**
 * The same rule from the cached record only (no I/O): rosters, notices and
 * self-group read sync. A person with no cached record is judged by the
 * record rules above (a pinned one is not trusted). A missing, stale or
 * expired record is read again in the background whatever the verdict: the
 * person may have enrolled since (contract 5.5), and later checks and the
 * member list then judge them by it.
 */
export function pqSnapshotVerdict(
  ctx: EngineContext,
  profileId: string,
  deviceKey: string
): PqVerdict {
  if (!pqAvailable(ctx)) {
    return verdictWithoutRecord(ctx, profileId);
  }
  const evaluation = ctx.pq.snapshot(profileId);
  if (!ctx.pq.isFresh(profileId)) {
    warmRecord(ctx, profileId);
    if (evaluation !== null) {
      return UNAPPROVED;
    }
  }
  return evaluation === null
    ? verdictWithoutRecord(ctx, profileId)
    : verdictOf(ctx, evaluation, deviceKey);
}

/**
 * Before a commit's "joined" notice judges a person's added device (contract
 * 5.5): makes sure this device has that person's current record, reading it
 * when none is cached or the cached one is stale or expired, so an enrolled
 * person is not judged by the wallet rule. Never throws; false when the
 * server answers device approval and the record cannot be read, and the
 * notice then marks the device unverified.
 */
export async function readPqRecordBeforeNotice(
  ctx: EngineContext,
  profileId: string
): Promise<boolean> {
  if (!pqAvailable(ctx)) {
    return true;
  }
  try {
    await applyPinRules(ctx, await ctx.pq.evaluate(profileId));
    return true;
  } catch {
    return false;
  }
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
