import {
  isUserRejectedSigningError,
  isWalletSigningError,
  WalletSigningError,
} from "@/helpers/wallet-error.helpers";

/** Declined in the wallet, or the wallet failed to sign; null otherwise. */
export type SubmissionSigningOutcome = "cancelled" | "failed" | null;

/** How a failed submission attempt ended at the wallet signature, if it did. */
export function getSubmissionSigningOutcome(
  error: unknown
): SubmissionSigningOutcome {
  if (isUserRejectedSigningError(error)) return "cancelled";
  if (isWalletSigningError(error)) return "failed";
  return null;
}

/**
 * A 6529 Network entry error raised while the wallet was asked to sign, other
 * than the artist declining or a refusal the chain explains itself, means
 * nothing was sent: report it as a signing failure. Otherwise null.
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
): WalletSigningError | null {
  if (!waitingForWallet || isKnownChainFailure) return null;
  if (isUserRejectedSigningError(error)) return null;
  return new WalletSigningError(error);
}
