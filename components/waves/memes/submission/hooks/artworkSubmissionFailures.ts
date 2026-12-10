import "@/i18n/namespaces/entry-edit";
import { chainRefusalName } from "@/components/chain-identity/chainErrorMessage";
import { chainWriteFailure } from "@/components/chain-waves/chainWavesErrorMessage";
import { isRejectedCompetitionCommand } from "@/helpers/competition.helpers";
import {
  isUserRejectedSigningError,
  isWalletSigningError,
} from "@/helpers/wallet-error.helpers";
import { CompetitionEntryReadBackError } from "@/hooks/competitions/competitionEntryReadBackError";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { getStructuredApiErrorCode } from "@/services/api/common-api";
import {
  getEntryEditErrorMessageKey,
  SIGNATURE_DECLINED,
} from "../edit/entryEditMessages";
import type { SubmissionPhase } from "../ui/SubmissionProgress";

export const ACTIVE_WALLET_CHANGED_ERROR =
  "The active wallet changed during submission";

/**
 * The 6529 Network's reason an entry didn't go in, in plain words (a
 * refusal from a block says the fee was charged), or null for 6529.io's
 * own errors. 6529.io's sanitizer would read "Network" or "wallet" in it
 * as a connection problem.
 */
export const chainEntryFailure = (
  locale: ReturnType<typeof useBrowserLocale>,
  error: unknown
): string | null => {
  const reason = chainWriteFailure(locale, error, "", "entry");
  return reason === "" ? null : reason;
};

/**
 * The 6529 Network's refusals of an edit that close the form for saving,
 * as the codes 6529.io's own refusals of an edit use.
 */
const CHAIN_EDIT_CLOSED_CODES: Readonly<Record<string, string>> = {
  EDIT_WINDOW_CLOSED: "COMPETITION_ENTRY_EDIT_WINDOW_CLOSED",
  ENTRY_NOT_ACTIVE: "COMPETITION_ENTRY_EDIT_NOT_ACTIVE",
  NOT_AUTHORIZED_FOR_OBJECT: "COMPETITION_ENTRY_EDIT_NOT_AUTHOR",
  PARTICIPATION_CLOSED: "COMPETITION_PARTICIPATION_CLOSED",
};

/**
 * How a failed edit reads in the form: a declined signature calmly, a known
 * refusal in plain words (the 6529 Network's for an entry there), anything
 * else without the server's own text.
 */
export function getEditFailure(
  locale: ReturnType<typeof useBrowserLocale>,
  error: unknown
): {
  readonly phase: SubmissionPhase;
  readonly message: string;
  readonly code: string | null;
} {
  if (isUserRejectedSigningError(error))
    return {
      phase: "idle",
      message: t(locale, "memes.entryEdit.signatureDeclined"),
      code: SIGNATURE_DECLINED,
    };
  // The wallet failed to sign: nothing was sent.
  if (isWalletSigningError(error))
    return {
      phase: "error",
      message: t(locale, "memes.entryEdit.signingFailed"),
      code: null,
    };
  const chainReason = chainWriteFailure(locale, error, "", "edit");
  if (chainReason !== "") {
    const name = chainRefusalName(error);
    return {
      phase: "error",
      message: chainReason,
      code: (name === null ? undefined : CHAIN_EDIT_CLOSED_CODES[name]) ?? null,
    };
  }
  // A refusal (4xx) saved nothing; anything else might have, and an edit
  // the server accepted but couldn't be read back did.
  const fallback =
    !(error instanceof CompetitionEntryReadBackError) &&
    isRejectedCompetitionCommand(error)
      ? "memes.entryEdit.error.saveRejected"
      : "memes.entryEdit.error.saveUnknown";
  return {
    phase: "error",
    message: t(locale, getEntryEditErrorMessageKey(error) ?? fallback),
    code: getStructuredApiErrorCode(error) ?? null,
  };
}

/**
 * How a failed submit ends: an edit keeps the outcome its save reported (a
 * changed wallet keeps its own message), a declined signature returns to
 * idle, anything else is an error with its reason.
 */
export function getSubmitFailure(
  locale: ReturnType<typeof useBrowserLocale>,
  error: unknown,
  isEdit: boolean,
  identityChangedMessage: string
): {
  readonly phase: SubmissionPhase;
  readonly message: string | undefined;
  readonly code: string | null;
} {
  const walletChanged =
    error instanceof Error && error.message === ACTIVE_WALLET_CHANGED_ERROR;
  // The form shows the localized wallet change, not the internal error.
  if (walletChanged)
    return { phase: "error", message: identityChangedMessage, code: null };
  if (isEdit) return getEditFailure(locale, error);
  if (isUserRejectedSigningError(error))
    return { phase: "idle", message: undefined, code: null };
  const message =
    chainEntryFailure(locale, error) ??
    (error instanceof Error
      ? error.message
      : "Submission failed. Please try again.");
  return { phase: "error", message, code: null };
}
