import {
  getStructuredApiErrorCode,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { recordDeviceSigningEvent } from "@/utils/monitoring/deviceSigningMonitoring";
import { isEd25519Supported } from "./ed25519";
import {
  requestSigningDecision,
  SignedWriteCancelledError,
  type SignedWriteAction,
  type SigningFailureReason,
} from "./signing-decision";

/**
 * Signing in again for writes a wave needs signed by this device. Loaded by
 * sign-write.ts only for writes in a wave that moved, so pages whose writes
 * never need it don't download it.
 */
export {
  isDeviceSignatureRequiredNow,
  noteDeviceSignatureRequired,
} from "./signature-requirement";

const DEVICE_SIGNATURE_REQUIRED_CODE = "DEVICE_SIGNATURE_REQUIRED";
/**
 * 6529.io's words when it refuses an unsigned write in a wave that moved.
 * Writes sent in the legacy error mode carry only the words. A proxy
 * session is refused with the same code and other words; signing in again
 * can't help it, so its refusal is shown as it is.
 */
const DEVICE_SIGNATURE_REQUIRED_PREFIX =
  "Posts in waves are now signed by your device.";
const DEVICE_SIGNATURE_REQUIRED_PROXY_PREFIX =
  "Posts in waves are now signed by the author's own device";

const messageOf = (error: unknown): string => {
  if (typeof error === "string") {
    return error;
  }
  return error instanceof Error ? error.message : "";
};

/**
 * Whether 6529.io refused an unsigned write because its wave needs this
 * device's signature, and signing in again on this device would set that
 * up. A proxy's refusal is not one: it is shown as it is.
 */
export function isDeviceSetupRefusal(error: unknown): boolean {
  const message = messageOf(error);
  if (message.startsWith(DEVICE_SIGNATURE_REQUIRED_PROXY_PREFIX)) {
    return false;
  }
  if (message.startsWith(DEVICE_SIGNATURE_REQUIRED_PREFIX)) {
    return true;
  }
  return (
    getStructuredApiErrorStatus(error) === 403 &&
    getStructuredApiErrorCode(error) === DEVICE_SIGNATURE_REQUIRED_CODE
  );
}

const isEd25519SupportedQuietly = async (): Promise<boolean> => {
  try {
    return await isEd25519Supported();
  } catch {
    return false;
  }
};

/**
 * Asks the user to sign in again on this device for a write its wave needs
 * signed. Resolves once a grant is set up, so the write is signed next;
 * throws when the user chooses not now, or this browser can't sign at all.
 * Nothing is sent meanwhile.
 */
export async function askToSetUp(
  action: SignedWriteAction,
  signal: AbortSignal | undefined
): Promise<void> {
  const reason: SigningFailureReason = (await isEd25519SupportedQuietly())
    ? "setup-required"
    : "browser-unsupported";
  const decision = await requestSigningDecision(
    { action, reason, signatureRequired: true },
    signal
  );
  recordDeviceSigningEvent("Signing setup answered", {
    signing_action: action,
    signing_fallback_reason: reason,
    decision,
  });
  if (decision !== "retry") {
    throw new SignedWriteCancelledError();
  }
}
