import { sha256, stringToBytes } from "viem/utils";
import type {
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
} from "@/lib/e2ee/api-types";
import type { E2eePqState } from "@/lib/e2ee/types";

export type ReviewAction = "acknowledge" | "confirm" | "cancel";
export interface ReviewSigner {
  readonly actor: string;
  readonly kind: "wallet" | "device";
}

const WAIT_MS = 48 * 60 * 60 * 1000;

/** Display only. The engine validates the notice's fixed-width hex fields
 * and signs the full intent, never this shorter comparison. */
export function firstComparisonCode(notice: ApiE2eePqFirstNotice): string {
  const input = [
    "6529/chat-protection/first-request-comparison/v2",
    notice.request_id.toLowerCase(),
    notice.device_key.toLowerCase(),
    notice.root_key_hash.toLowerCase(),
    notice.expected_backup_id.toLowerCase(),
    notice.challenge.toLowerCase(),
  ].join("\n");
  const digest = sha256(stringToBytes(input));
  const prefix = BigInt(digest.slice(0, 18)); // 0x and the first eight bytes
  const digits = (prefix % 1_000_000_000_000n).toString().padStart(12, "0");
  return [digits.slice(0, 4), digits.slice(4, 8), digits.slice(8)].join(" ");
}

/** Never use the old server's opt-in flag alone. The engine verifies the
 * negotiated version and the host before enabling a positive action. */
export function firstState(
  pq: E2eePqState,
  profileId: string | null
): ApiE2eePqFirstState | null {
  const state = pq.firstEnrolment;
  return state?.version === 1 && state.profile_id === profileId && !pq.enrolled
    ? state
    : null;
}

export function mayRestart(notice: ApiE2eePqFirstNotice): boolean {
  return (
    notice.status === "expired" ||
    notice.status === "cancelled" ||
    notice.status === "frozen"
  );
}

export function canPropose(pq: E2eePqState, profileId: string | null): boolean {
  const state = firstState(pq, profileId);
  return (
    pq.enrolmentEnabled === true &&
    pq.enrolmentUnavailable !== true &&
    !pq.thisDevice.keyConflict &&
    state?.enabled === true &&
    state.has_independent_proof === true &&
    !!state.primary_wallet &&
    state.primary_wallet === pq.firstWallet &&
    !!pq.firstDeviceKey &&
    (state.request === null || mayRestart(state.request))
  );
}

function signersFor(pq: E2eePqState): ReviewSigner[] {
  const signers: ReviewSigner[] = [];
  if (pq.firstDeviceKey)
    signers.push({ actor: pq.firstDeviceKey, kind: "device" });
  if (pq.firstWallet) signers.push({ actor: pq.firstWallet, kind: "wallet" });
  return signers;
}

/** A signed receipt starts the wait. Elapsed time alone never enables
 * confirmation. The server issues a separate challenge only when ready. */
function eligibleAction(
  notice: ApiE2eePqFirstNotice,
  now: number
): ReviewAction | null {
  if (
    notice.status === "pending" &&
    notice.acknowledged_by === null &&
    notice.confirm_after === null &&
    now + WAIT_MS < notice.expires_at
  ) {
    return "acknowledge";
  }
  if (
    notice.status === "ready" &&
    notice.confirm_challenge &&
    notice.confirm_after !== null &&
    notice.confirm_after >= notice.created_at + WAIT_MS &&
    now >= notice.confirm_after
  )
    return "confirm";
  return null;
}

export type RequestOrigin = "here" | "other" | "mismatch" | "unverified";

function reviewsWithSecondWallet(
  pq: E2eePqState,
  notice: ApiE2eePqFirstNotice
): boolean {
  const wallet = pq.firstWallet;
  return (
    !!wallet &&
    wallet !== notice.primary_wallet &&
    notice.eligible_actors.includes(wallet) &&
    (notice.acknowledged_by === null || notice.acknowledged_by === wallet)
  );
}

/** The server can name this device even if it never made the request.
 * Only a successful local lookup can establish where to compare codes. */
function requestOrigin(
  pq: E2eePqState,
  notice: ApiE2eePqFirstNotice,
  localDeviceKey: string | null
): RequestOrigin {
  const recorded = pq.firstLocalRequestId;
  if (
    recorded === undefined ||
    !localDeviceKey ||
    pq.firstDeviceKey !== localDeviceKey
  )
    return "unverified";
  const namesThisDevice = pq.firstDeviceKey === notice.device_key;
  if (recorded === null) return namesThisDevice ? "unverified" : "other";
  // A previous request on this device must not block a later one made
  // elsewhere. A matching ID attributed to a different key is inconsistent.
  if (recorded === notice.request_id)
    return namesThisDevice ? "here" : "mismatch";
  return namesThisDevice ? "mismatch" : "other";
}

export function reviewActions(
  pq: E2eePqState,
  state: ApiE2eePqFirstState,
  notice: ApiE2eePqFirstNotice,
  now: number,
  localDeviceKey: string | null
) {
  // The display clock rounds down to the minute. A freshly issued
  // notice must allow immediate review and cancellation in that minute.
  const open =
    now < notice.expires_at &&
    ["pending", "waiting", "ready"].includes(notice.status);
  const enabled =
    pq.enrolmentUnavailable !== true &&
    pq.enrolmentEnabled === true &&
    state.enabled === true &&
    state.has_independent_proof === true &&
    state.primary_wallet === notice.primary_wallet;
  const signers = signersFor(pq).filter(
    ({ actor, kind }) => kind === "wallet" || actor === localDeviceKey
  );
  const origin = requestOrigin(pq, notice, localDeviceKey);
  const showRequest = open && (origin === "other" || origin === "here");
  const secondWallet = origin === "here" && reviewsWithSecondWallet(pq, notice);
  const canReview = open && enabled && (origin === "other" || secondWallet);
  const action = canReview ? eligibleAction(notice, now) : null;
  const positive = action
    ? signers.filter(
        ({ actor }) =>
          actor !== notice.primary_wallet &&
          actor !== notice.device_key &&
          notice.eligible_actors.includes(actor) &&
          (action !== "confirm" || actor === notice.acknowledged_by)
      )
    : [];
  const cancel = open
    ? signers.filter(({ actor }) => notice.cancel_actors.includes(actor))
    : [];
  const showSigningHelp =
    canReview && (notice.acknowledged_by !== null || action === "acknowledge");
  return {
    action,
    positive,
    cancel,
    open,
    enabled,
    showSigningHelp,
    origin,
    showRequest,
    secondWallet,
  };
}
