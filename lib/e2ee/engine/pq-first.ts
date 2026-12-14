import { supportsPqFirstEnrolment } from "@/services/desktop/pqFirstCapability";
import type {
  ApiE2eeMe,
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
  ApiE2eePqEnrolmentRequest,
} from "../api-types";
import { asE2eeApiError } from "../api-errors";
import { bytesToBase64, hexToBytes, isHex } from "../bytes";
import { digestBytes } from "../digests";
import {
  buildFirstIntent,
  firstIntentDigest,
  openFirstNotice,
  validFirstState,
  WAIT_MS,
  type FirstIntent,
} from "../pq/first-enrolment";
import { enrolmentId } from "../pq/records";
import type { E2eePqFirstDecision, E2eePqEnrolResult } from "../types";
import { requireDevice, requireMls, type EngineContext } from "./context";
import {
  E2eeError,
  E2EE_SIGNATURE_REJECTED,
  isE2eeSignatureRejection,
} from "./errors";
import {
  localFirstRequestId,
  readFirstLocal,
  saveFirstLocal,
} from "./pq-first-local";
import { lower } from "./pq-pins";
import { pqRequestError } from "./pq-signing";

function unavailable(): never {
  throw new E2eeError("E2EE_PQ_UNAVAILABLE");
}
function badResponse(): never {
  throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
}

/** Negotiate with the current host and server, independently of existing pins.
 * A notice fetch failing does not interrupt access to existing chats. */
export async function readFirstState(
  ctx: EngineContext,
  me: ApiE2eeMe,
  read: number
): Promise<void> {
  if (read !== ctx.pq.enrolmentRead) return;
  // A stopped device checks its listing only. Revocation verification and
  // any decision about local data belong to the normal device refresh.
  const ownKey = ctx.device?.deviceKey;
  const listedRevoked = me.devices.some(
    (record) =>
      record.device_key.toLowerCase() === ownKey && record.revoked_at !== null
  );
  const canRead =
    !listedRevoked &&
    me.profile_id === ctx.profileId &&
    me.pq_first_enrolment_version === 1 &&
    me.pq_enrolment_id === null &&
    me.pq_enrolment_enabled !== true;
  let state: ApiE2eePqFirstState | null = null;
  let host = false;
  if (canRead) {
    try {
      const [answer, supported] = await Promise.all([
        ctx.api.getPqFirstEnrolment(ctx.device?.deviceKey),
        supportsPqFirstEnrolment(),
      ]);
      if (
        validFirstState(answer, ctx.profileId) &&
        answer.request?.status !== "activated"
      )
        state = answer;
      host = supported;
    } catch {
      // No back-compatibility path to a legacy opt-in.
    }
  }
  const local = state ? await readFirstLocal(ctx) : null;
  if (read !== ctx.pq.enrolmentRead || ctx.disposed) return;
  ctx.pq.firstLocal = local;
  // A stale flag can request a private refresh. It cannot create a new
  // prompt or suppress an authenticated cancellation path.
  const open = !!state?.request && openFirstNotice(state.request);
  const consistent =
    me.pq_enrolment_enabled === false && me.pq_first_enrolment_pending === open;
  ctx.pq.enrolmentUnavailable =
    canRead &&
    (!state || !consistent) &&
    (me.pq_first_enrolment_pending === true ||
      ctx.pq.enrolmentEnabled ||
      ctx.pq.enrolmentUnavailable);
  ctx.pq.firstEnrolment = state;
  ctx.pq.enrolmentEnabled =
    host &&
    local !== null &&
    consistent &&
    me.pq_first_enrolment_enabled === true &&
    state?.enabled === true;
}

export async function signWithWallet(
  ctx: EngineContext,
  typedData: Parameters<EngineContext["options"]["signTypedData"]>[0]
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

export function requireFirstRequest(ctx: EngineContext): void {
  const state = ctx.pq.firstEnrolment;
  if (
    ctx.disposed ||
    !ctx.pq.enrolmentEnabled ||
    localFirstRequestId(ctx) === undefined ||
    state?.enabled !== true ||
    !state.has_independent_proof ||
    (state.request && openFirstNotice(state.request)) ||
    ctx.pq.server?.enrolmentId !== null
  )
    unavailable();
  if (state.primary_wallet !== lower(ctx.options.wallet))
    throw new E2eeError("E2EE_PQ_OTHER_WALLET");
}

function rejectRefusal(ctx: EngineContext, error: unknown): never {
  const api = asE2eeApiError(error);
  if (api?.code === "E2EE_PQ_CONFLICT" && api.reason === "enrolment_disabled") {
    ctx.pq.closeEnrolment();
    ctx.store.touch();
    unavailable();
  }
  throw pqRequestError(error);
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new E2eeError(E2EE_SIGNATURE_REJECTED);
}

function matchResponse(
  state: ApiE2eePqFirstState,
  intent: FirstIntent,
  expected: ApiE2eePqFirstNotice["status"]
): ApiE2eePqFirstNotice {
  if (!validFirstState(state, intent.profile)) badResponse();
  const n = state.request;
  if (
    n?.status !== expected ||
    n.device_key !== intent.deviceKey ||
    n.request_id !== intent.requestId ||
    n.root_key_hash !== intent.rootKeyHash ||
    n.expected_backup_id !== intent.backupId ||
    n.primary_wallet !== intent.primaryWallet
  )
    badResponse();
  return n;
}

export async function sendFirstRequest(
  ctx: EngineContext,
  proposal: ApiE2eePqEnrolmentRequest & { expected_backup_id: string },
  deviceKey: string,
  signal?: AbortSignal
): Promise<E2eePqEnrolResult> {
  const sender = ctx.device;
  if (sender?.deviceKey !== deviceKey) unavailable();
  const fields = proposal.enrolment;
  const intent: FirstIntent = {
    action: "request",
    profile: ctx.profileId,
    requestId: enrolmentId(fields),
    deviceKey,
    rootKeyHash: fields.root_key_hash,
    primaryWallet: lower(fields.wallet),
    backupId: proposal.expected_backup_id,
    actor: lower(fields.wallet),
    challenge: fields.nonce,
  };
  requireFirstRequest(ctx);
  throwIfAborted(signal);
  const signature = await signWithWallet(ctx, buildFirstIntent(intent));
  requireFirstRequest(ctx);
  throwIfAborted(signal);
  if (ctx.device !== sender || sender.deviceKey !== deviceKey) unavailable();
  const previous = localFirstRequestId(ctx);
  if (previous === undefined) unavailable();
  const prior = ctx.pq.firstEnrolment?.request?.request_id;
  const result = await ctx.api
    .requestPqFirstEnrolment({
      version: 1,
      proposal,
      device_key: deviceKey,
      signature,
    })
    .catch((error: unknown) => rejectRefusal(ctx, error));
  matchResponse(result, intent, "pending");
  await saveFirstLocal(ctx, sender, intent, prior, previous);
  // Never populate the active slot, authorize a sibling, revoke or pin from this response.
  ctx.pq.enrolmentRead += 1;
  if (ctx.pq.firstEnrolment?.request?.request_id !== intent.requestId)
    ctx.pq.firstEnrolment = result;
  ctx.store.touch();
  return { pending: true, requestId: intent.requestId };
}

function actionChallenge(
  n: ApiE2eePqFirstNotice,
  input: E2eePqFirstDecision,
  now: number
): string {
  const { actor, action } = input;
  if (!openFirstNotice(n) || n.expires_at <= now) unavailable();
  if (action === "cancel" && n.cancel_actors.includes(actor))
    return n.challenge;
  if (
    actor === n.device_key ||
    actor === n.primary_wallet ||
    !n.eligible_actors.includes(actor)
  )
    unavailable();
  if (
    action === "acknowledge" &&
    n.status === "pending" &&
    now + WAIT_MS < n.expires_at
  )
    return n.challenge;
  if (
    action === "confirm" &&
    n.status === "ready" &&
    n.acknowledged_by === actor &&
    n.confirm_after !== null &&
    now >= n.confirm_after &&
    n.confirm_challenge !== null
  )
    return n.confirm_challenge;
  return unavailable();
}

function canReviewHere(
  ctx: EngineContext,
  notice: ApiE2eePqFirstNotice,
  actor: string
): boolean {
  const local = localFirstRequestId(ctx);
  if (ctx.device?.deviceKey !== notice.device_key)
    return local !== undefined && local !== notice.request_id;
  return local === notice.request_id && isHex(actor, 20);
}

function decisionIntent(
  ctx: EngineContext,
  input: E2eePqFirstDecision
): FirstIntent {
  const state = ctx.pq.firstEnrolment;
  if (!state) unavailable();
  const n = state.request;
  if (
    ctx.disposed ||
    n?.request_id !== input.requestId ||
    ctx.pq.server?.enrolmentId !== null
  )
    unavailable();
  if (
    input.action !== "cancel" &&
    (!ctx.pq.enrolmentEnabled ||
      !state.enabled ||
      !state.has_independent_proof ||
      !canReviewHere(ctx, n, input.actor))
  )
    unavailable();
  if (
    input.actor !== lower(ctx.options.wallet) &&
    input.actor !== ctx.device?.deviceKey
  )
    unavailable();
  return {
    action: input.action,
    profile: ctx.profileId,
    requestId: n.request_id,
    deviceKey: n.device_key,
    rootKeyHash: n.root_key_hash,
    primaryWallet: n.primary_wallet,
    backupId: n.expected_backup_id,
    actor: input.actor,
    challenge: actionChallenge(n, input, ctx.now()),
  };
}

async function signDecision(
  ctx: EngineContext,
  intent: FirstIntent
): Promise<string> {
  if (intent.actor === lower(ctx.options.wallet)) {
    if (!(await supportsPqFirstEnrolment())) unavailable();
    return signWithWallet(ctx, buildFirstIntent(intent));
  }
  if (intent.actor !== requireDevice(ctx).deviceKey) unavailable();
  const signed = requireMls(ctx).signDigest(
    digestBytes(firstIntentDigest(intent))
  );
  if (!isHex(signed, 64)) badResponse();
  return bytesToBase64(hexToBytes(signed));
}

/** Bind to the notice actually reviewed and refresh before the prompt, then again
 * before accepting the result. A wallet session is never a second proof. */
export async function decideFirst(
  ctx: EngineContext,
  input: E2eePqFirstDecision,
  refresh: () => Promise<void>
): Promise<void> {
  const seen = firstIntentDigest(decisionIntent(ctx, input));
  const reviewer =
    input.action === "cancel"
      ? null
      : {
          deviceKey: ctx.device?.deviceKey,
          requestId: localFirstRequestId(ctx),
        };
  const checkReviewer = () => {
    if (
      reviewer &&
      (ctx.device?.deviceKey !== reviewer.deviceKey ||
        localFirstRequestId(ctx) !== reviewer.requestId)
    )
      unavailable();
  };
  await refresh();
  checkReviewer();
  const intent = decisionIntent(ctx, input);
  if (firstIntentDigest(intent) !== seen) unavailable();
  const signature = await signDecision(ctx, intent);
  if (reviewer) {
    const local = await readFirstLocal(ctx);
    checkReviewer();
    if (
      !local ||
      local.deviceKey !== reviewer.deviceKey ||
      local.requestId !== reviewer.requestId
    )
      unavailable();
  }
  if (firstIntentDigest(decisionIntent(ctx, input)) !== seen) unavailable();
  const result = await ctx.api
    .actOnPqFirstEnrolment({
      version: 1,
      action: input.action,
      request_id: input.requestId,
      actor: input.actor,
      challenge: intent.challenge,
      signature,
    })
    .catch((error: unknown) => rejectRefusal(ctx, error));
  const status = {
    acknowledge: "waiting",
    confirm: "activated",
    cancel: "cancelled",
  } as const;
  const n = matchResponse(result, intent, status[input.action]);
  if (input.action !== "cancel" && n.acknowledged_by !== input.actor)
    badResponse();
  ctx.pq.enrolmentRead += 1;
  ctx.pq.firstEnrolment = result;
  if (input.action === "confirm") {
    ctx.pq.closeEnrolment();
    ctx.pq.enrolmentUnavailable = false;
    ctx.pq.invalidate(ctx.profileId);
    await refresh();
    const verified = await ctx.pq.evaluate(ctx.profileId, 0);
    if (
      ctx.pq.server?.enrolmentId !== intent.requestId ||
      verified.enrolment?.id !== intent.requestId ||
      verified.enrolment.root_key_hash !== intent.rootKeyHash
    )
      badResponse();
  }
  ctx.store.touch();
}
