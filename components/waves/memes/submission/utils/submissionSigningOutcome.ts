import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import {
  getCompetitionSignatureFailureKey,
  toCompetitionSignatureError,
} from "@/hooks/competitions/useCompetitionSignature";
import type { MessageKey } from "@/i18n/messages";

/**
 * How a submission attempt ended at the wallet signature: declined, no wallet
 * connected to sign, or the wallet failed to sign; null otherwise.
 */
export type SubmissionSigningOutcome =
  | "cancelled"
  | "walletRequired"
  | "failed"
  | null;

const OUTCOME_BY_SIGNATURE_FAILURE_KEY: Partial<
  Record<MessageKey, Exclude<SubmissionSigningOutcome, null>>
> = {
  "competitions.signatureCancelled": "cancelled",
  "competitions.signatureWalletRequired": "walletRequired",
  "competitions.signatureFailed": "failed",
};

/** The form's message for an outcome that stops the attempt with an error. */
export const SIGNING_OUTCOME_ERROR_KEYS = {
  walletRequired: "memes.submission.signing.walletRequired",
  failed: "memes.submission.signing.failed",
} as const satisfies Record<"walletRequired" | "failed", MessageKey>;

/** How a failed submission attempt ended at the wallet signature, if it did. */
export function getSubmissionSigningOutcome(
  error: unknown
): SubmissionSigningOutcome {
  if (isUserRejectedSigningError(error)) return "cancelled";
  const key = getCompetitionSignatureFailureKey(error);
  return key === null ? null : (OUTCOME_BY_SIGNATURE_FAILURE_KEY[key] ?? null);
}

/**
 * A 6529 Network entry error raised while the wallet was asked to sign, other
 * than the artist declining or a refusal the chain explains itself, means
 * nothing was sent: report it as a signature-step failure. Otherwise null.
 */
export function toChainWalletSigningError(
  error: unknown,
  {
    waitingForWallet,
    isKnownChainFailure,
  }: {
    readonly waitingForWallet: boolean;
    readonly isKnownChainFailure: boolean;
  }
): Error | null {
  if (!waitingForWallet || isKnownChainFailure) return null;
  if (isUserRejectedSigningError(error)) return null;
  return toCompetitionSignatureError(error);
}
