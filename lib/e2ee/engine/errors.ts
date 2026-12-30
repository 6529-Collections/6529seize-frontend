import { asE2eeApiError } from "../api-errors";

/** The API rejected this browser's sign-in, rather than its encryption key. */
export const E2EE_SESSION_EXPIRED = "E2EE_SESSION_EXPIRED";

/** Code used when the user declines the device-grant wallet signature. */
export const E2EE_SIGNATURE_REJECTED = "E2EE_SIGNATURE_REJECTED";

/**
 * This device is listed as revoked but the revocation does not verify here:
 * it stops (no sync, no sends) and its local data is kept.
 */
export const E2EE_REVOCATION_UNVERIFIED = "E2EE_REVOCATION_UNVERIFIED";

interface ErrorLike {
  readonly name?: unknown;
  readonly code?: unknown;
  readonly message?: unknown;
  readonly cause?: unknown;
}

const MAX_CAUSE_DEPTH = 5;

const isRejectionShape = (value: ErrorLike): boolean =>
  value.name === "UserRejectedRequestError" ||
  value.code === 4001 ||
  value.code === "4001" ||
  value.code === E2EE_SIGNATURE_REJECTED ||
  value.message === E2EE_SIGNATURE_REJECTED;

/** True for a wallet "user rejected" error, possibly wrapped in causes. */
export function isE2eeSignatureRejection(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (current === null || typeof current !== "object") {
      return false;
    }
    const value = current as ErrorLike;
    if (isRejectionShape(value)) {
      return true;
    }
    current = value.cause;
  }
  return false;
}

/**
 * Engine errors carry a stable code; the UI maps codes to copy (contract 12:
 * the engine never returns user-visible strings).
 */
type E2eeErrorCode =
  | "E2EE_NOT_READY"
  | "E2EE_UNSUPPORTED"
  | "E2EE_NO_CONVERSATION"
  | "E2EE_CONVERSATION_INACTIVE"
  | "E2EE_PIN_INVALID"
  | "E2EE_SUPERSEDED"
  | "E2EE_NOT_ADMIN"
  | "E2EE_NOT_ALLOWED"
  | "E2EE_DM_TARGET"
  | "E2EE_POLICY"
  | "E2EE_BLOCKED"
  | "E2EE_NO_DEVICES"
  | "E2EE_NO_MESSAGE"
  | "E2EE_NOT_SENDER"
  | "E2EE_REPORT_UNAVAILABLE"
  | "E2EE_NO_ATTACHMENT"
  | "E2EE_ATTACHMENTS_DISABLED"
  | "E2EE_INVALID_INPUT"
  | "E2EE_DEVICE_LIMIT"
  | typeof E2EE_SIGNATURE_REJECTED
  | "E2EE_SIGNATURE_FAILED"
  | typeof E2EE_REVOCATION_UNVERIFIED
  | "E2EE_LOGIN_GRANT_REJECTED"
  | "E2EE_DEVICE_MISMATCH"
  | "E2EE_ACCOUNT_MISMATCH"
  | "E2EE_COMMIT_FAILED"
  | "E2EE_SEND_FAILED"
  | "E2EE_DISPOSED"
  // Post-quantum device approval (D258(b), engine/pq.ts)
  | "E2EE_PQ_UNAVAILABLE" // the server has no device approval
  | "E2EE_PQ_NO_APPROVAL_KEY" // this device has no announced approval key
  | "E2EE_PQ_OTHER_WALLET" // the connected wallet is not this device's
  | "E2EE_PQ_NOT_ENROLLED" // the profile has no enrolment
  | "E2EE_PQ_NEEDS_ACCEPT" // its enrolment waits for the user's accept
  | "E2EE_PQ_CANNOT_APPROVE" // this device holds no key that may approve
  | "E2EE_PQ_CODE_NO_MATCH" // no pending device, or several, has the code
  | "E2EE_PQ_WRONG_RECOVERY_CODE" // not the root of the enrolment
  | "E2EE_PQ_ALREADY_ENROLLED" // 409: enrolled, and resets are off
  | "E2EE_PQ_RESET_BLOCKED" // 409: an approved device was seen in 7 days
  | "E2EE_PQ_REFUSED" // 400: the server refused a record (message: reason)
  | "E2EE_PQ_SELF_REFUSED" // enrolled, but this device's own grant refused
  | "E2EE_PQ_BAD_RESPONSE" // the stored enrolment is not the one signed
  | "E2EE_PQ_KEY_CHANGED"; // the key to accept is no longer the server's

export class E2eeError extends Error {
  readonly code: E2eeErrorCode;

  constructor(code: E2eeErrorCode, message?: string, options?: ErrorOptions) {
    super(message ?? code, options);
    this.name = "E2eeError";
    this.code = code;
  }
}

/** A failure that should pause processing and retry later (network). */
export class RetryableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RetryableError";
  }
}

export const errorMessage = (error: unknown): string => {
  if (asE2eeApiError(error)?.status === 401) {
    return E2EE_SESSION_EXPIRED;
  }
  if (error instanceof E2eeError) {
    return error.code;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "E2EE_UNKNOWN";
};
