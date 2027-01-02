import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-backup-setup";
import "@/i18n/namespaces/e2ee-pq";
import { asE2eeApiError } from "@/lib/e2ee/api-errors";
import { getE2eeErrorCode } from "../e2eeErrors";

/** Where an enrolment failure sends the person back to. */
type PqEnrolErrorStep = "code" | "devices";

const REFUSED: MessageKey = "e2ee.pq.error.refused";
const ELSEWHERE: MessageKey = "e2ee.pq.approve.elsewhere";
const NOT_READY: MessageKey = "e2ee.pq.error.notReady";

const ERROR_KEYS: Readonly<Record<string, MessageKey>> = {
  E2EE_SIGNATURE_REJECTED: "e2ee.pq.error.declined",
  E2EE_SIGNATURE_FAILED: "e2ee.pq.error.walletFailed",
  E2EE_PQ_ALREADY_ENROLLED: "e2ee.pq.error.alreadyOn",
  E2EE_PQ_NO_APPROVAL_KEY: NOT_READY,
  E2EE_PQ_OTHER_WALLET: "e2ee.pq.error.otherWallet",
  E2EE_NOT_READY: NOT_READY,
  E2EE_PQ_UNAVAILABLE: "e2ee.pq.error.unavailable",
  E2EE_PQ_REFUSED: REFUSED,
  E2EE_PQ_RESET_BLOCKED: REFUSED,
  E2EE_PQ_CONFLICT: REFUSED,
  E2EE_RATE_LIMITED: "e2ee.pq.first.rateLimited",
  E2EE_BAD_PQ_ENROLMENT: REFUSED,
  E2EE_BAD_PQ_GRANT: REFUSED,
  E2EE_PQ_CODE_NO_MATCH: "e2ee.pq.error.noMatch",
  E2EE_PQ_CANNOT_APPROVE: ELSEWHERE,
  E2EE_PQ_NEEDS_ACCEPT: ELSEWHERE,
  E2EE_PQ_NOT_ENROLLED: "e2ee.pq.error.unavailable",
  E2EE_PQ_WRONG_RECOVERY_CODE: "e2ee.pq.error.wrongRecoveryCode",
  E2EE_PQ_SELF_REFUSED: REFUSED,
  E2EE_PQ_BAD_RESPONSE: "e2ee.pq.error.badResponse",
  E2EE_PQ_KEY_CHANGED: "e2ee.pq.error.keyChanged",
};

// pqRequestError passes these conflicts through. Display only known reasons.
const FIRST_CONFLICT_KEYS = new Map<string, MessageKey>([
  ["request_limit", "e2ee.pq.first.requestLimit"],
  ["primary_too_recent", "e2ee.pq.first.primaryRecent"],
  ["independent_proof_required", "e2ee.pq.first.history"],
  ["primary_wallet_required", "e2ee.pq.first.primaryRequired"],
  ["request_pending", "e2ee.pq.first.requestPending"],
  ["request_changed", "e2ee.pq.first.requestChanged"],
  ["notice_already_received", "e2ee.pq.first.requestChanged"],
  ["request_not_pending", "e2ee.pq.first.requestChanged"],
  ["request_used", "e2ee.pq.first.requestUsed"],
  ["acknowledgement_too_late", "e2ee.pq.first.tooLate"],
  ["request_not_ready", "e2ee.pq.first.notReady"],
  ["enrolment_disabled", "e2ee.pq.error.unavailableNow"],
  ["backup_changed", "e2ee.pq.error.backupChanged"],
]);

/** Copy for a post-quantum flow's failure (engine codes only, never text). */
export function getPqErrorKey(error: unknown): MessageKey {
  const api = asE2eeApiError(error);
  if (api?.status === 429) return "e2ee.pq.first.rateLimited";
  if (api?.code === "E2EE_PQ_CONFLICT" && api.reason) {
    return FIRST_CONFLICT_KEYS.get(api.reason) ?? REFUSED;
  }
  const code = getE2eeErrorCode(error);
  return (code ? ERROR_KEYS[code] : undefined) ?? "e2ee.pq.error.generic";
}

/** A write with no trustworthy answer may have taken effect. Never advise
 * signing again until the person has refreshed the request. */
export function getPqFirstReviewError(error: unknown): MessageKey {
  const api = asE2eeApiError(error);
  if (api && (api.status === 0 || api.status >= 500))
    return "e2ee.pq.first.failed";
  const key = getPqErrorKey(error);
  if (key === "e2ee.pq.error.declined") return "e2ee.pq.first.declined";
  if (key === "e2ee.pq.error.badResponse" || key === "e2ee.pq.error.generic")
    return "e2ee.pq.first.failed";
  if (key === "e2ee.pq.error.unavailable")
    return "e2ee.pq.error.unavailableNow";
  return key;
}

/**
 * Copy for a failed `enrolPq`, and the step that can fix it: a device list
 * that no longer matches, or keeps too many, goes back to the list, a secret
 * the engine refused back to the code, everything else stays on the list
 * with Try again.
 */
export function getPqEnrolError(error: unknown): {
  readonly key: MessageKey;
  readonly step: PqEnrolErrorStep;
} {
  const code = getE2eeErrorCode(error);
  const apiError = asE2eeApiError(error);
  if (
    apiError?.code === "E2EE_PQ_CONFLICT" &&
    apiError.reason === "backup_changed"
  ) {
    return { key: "e2ee.pq.error.backupChanged", step: "code" };
  }
  if (code === "E2EE_INVALID_INPUT") {
    const field = error instanceof Error ? error.message : "";
    if (field === "recoverySecret") {
      return { key: "e2ee.backup.error.codeFormat", step: "code" };
    }
    return field === "keepDeviceKeys.count"
      ? { key: "e2ee.pq.enrol.devices.tooMany", step: "devices" }
      : { key: "e2ee.pq.error.devicesChanged", step: "devices" };
  }
  return { key: getPqErrorKey(error), step: "devices" };
}

/**
 * The server's refusal of a revocation by a device that is not approved
 * under the profile's enrolment (contract v1.2 section 10.4), or the
 * engine's own refusal before it asks.
 */
export function isPqRevokeRefusal(error: unknown): boolean {
  const apiError = asE2eeApiError(error);
  if (apiError) {
    return (
      apiError.code === "E2EE_NOT_YOUR_DEVICE" &&
      apiError.reason === "revoker_not_approved"
    );
  }
  return getE2eeErrorCode(error) === "E2EE_NOT_ALLOWED";
}
