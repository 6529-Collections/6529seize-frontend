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
 * 6529.io's opening words when it refuses an unsigned write in a wave that
 * moved, in each wording it has used. Writes sent in the legacy error mode
 * carry only the words; the others carry the code too.
 */
const SETUP_WORDS = [
  "Posts in waves are now signed by your device.",
  "Writes in waves that moved to the 6529 Network are signed by your device.",
] as const;
/**
 * Refusals with the same code that signing in again can't help: a proxy
 * writing for the author, and a chat-post rating, which takes no signature
 * at all. They are shown as they are.
 */
const NOT_SETUP_WORDS = [
  "Posts in waves are now signed by the author's own device",
  "In waves that moved to the 6529 Network, posts are signed by the author's own device",
  "Ratings of chat posts in waves that moved to the 6529 Network",
] as const;

const messageOf = (error: unknown): string => {
  if (typeof error === "string") {
    return error;
  }
  return error instanceof Error ? error.message : "";
};

/**
 * Whether 6529.io refused an unsigned write because its wave needs this
 * device's signature, and signing in again on this device would set that
 * up. Decided by the session and the code; the words only matter for the
 * legacy error mode and as a second check. A proxy session's refusal is
 * never one: it is shown as it is.
 */
export function isDeviceSetupRefusal(
  error: unknown,
  { proxySession = false }: { readonly proxySession?: boolean } = {}
): boolean {
  if (proxySession) {
    return false;
  }
  const message = messageOf(error);
  if (NOT_SETUP_WORDS.some((words) => message.startsWith(words))) {
    return false;
  }
  if (
    getStructuredApiErrorStatus(error) === 403 &&
    getStructuredApiErrorCode(error) === DEVICE_SIGNATURE_REQUIRED_CODE
  ) {
    return true;
  }
  return SETUP_WORDS.some((words) => message.startsWith(words));
}

const isEd25519SupportedQuietly = async (): Promise<boolean> => {
  try {
    return await isEd25519Supported();
  } catch {
    return false;
  }
};

/**
 * Asks the user to turn on signed posts on this device for a write its wave
 * needs signed. Resolves once a grant is set up, so the write is signed next;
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
