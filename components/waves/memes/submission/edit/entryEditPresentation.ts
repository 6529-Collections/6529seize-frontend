import "@/i18n/namespaces/entry-edit";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import type { SubmissionPhase } from "../ui/SubmissionProgress";
import type { SubmissionEditCopy } from "../ui/SubmissionActionButton";
import {
  formatEntryEditTimeLeft,
  getEntryEditClosedReason,
  SIGNATURE_DECLINED,
} from "./entryEditMessages";
import type { EntryEditClosedReason } from "./useEntryEditSave";

/**
 * Where an edit stands after its last save: the time left (0 once the server
 * said the window closed), whether Save is still offered, and the message the
 * form keeps showing until the next try.
 */
export function getEntryEditOutcome({
  isEdit,
  minutesLeft,
  isChecking,
  checkError,
  checkClosedReason,
  submissionPhase,
  submissionError,
  submissionErrorCode,
}: {
  readonly isEdit: boolean;
  readonly minutesLeft: number;
  readonly isChecking: boolean;
  /** A refusal found before signing. */
  readonly checkError: string | null;
  readonly checkClosedReason: EntryEditClosedReason | null;
  readonly submissionPhase: SubmissionPhase;
  readonly submissionError: string | undefined;
  readonly submissionErrorCode: string | null;
}): {
  readonly minutesLeft: number;
  readonly closed: boolean;
  readonly error: string | null;
  readonly notice: string | null;
} {
  if (!isEdit) return { minutesLeft, closed: false, error: null, notice: null };
  const failed = submissionPhase === "error";
  const closedReason =
    checkClosedReason ??
    (failed ? getEntryEditClosedReason(submissionErrorCode) : null);
  const left = closedReason === "window" ? 0 : minutesLeft;
  // A new check replaces the last save's outcome.
  const lastSave = isChecking ? null : (submissionError ?? null);
  return {
    minutesLeft: left,
    closed: left === 0 || closedReason !== null,
    error: checkError ?? (failed ? lastSave : null),
    notice: submissionErrorCode === SIGNATURE_DECLINED ? lastSave : null,
  };
}

/** The window's polite announcement: closed, or the last minutes left. */
function getWindowStatus(
  locale: SupportedLocale,
  minutesLeft: number,
  closed: boolean,
  closedText: string
): string {
  if (minutesLeft === 0) return closedText;
  // Announced as the window nears its end, not every minute.
  return !closed && minutesLeft <= 2
    ? formatEntryEditTimeLeft(locale, minutesLeft)
    : "";
}

/** Title, submit label and edit-window copy of the Memes submission form. */
export function getSubmissionFormCopy({
  locale,
  isEdit,
  isResubmission,
  minutesLeft,
  succeeded,
  isCheckingEdit,
  closed = false,
  onNetwork = false,
}: {
  readonly locale: SupportedLocale;
  readonly isEdit: boolean;
  readonly isResubmission: boolean;
  readonly minutesLeft: number;
  readonly succeeded: boolean;
  readonly isCheckingEdit: boolean;
  /** The edit can no longer be saved. */
  readonly closed?: boolean | undefined;
  /**
   * The edit goes to the 6529 Network: the wallet signs SUBMISSION_EDIT,
   * which costs a fee, after the wave's ENTRY_CREATE consent when it asks
   * for one.
   */
  readonly onNetwork?: boolean | undefined;
}): {
  readonly title: string;
  readonly submitLabel: string;
  /** Replaces the shell description while editing; undefined otherwise. */
  readonly editDescription: string | undefined;
  /** Polite live announcement while editing. */
  readonly editStatus: string;
  /** An edit's button labels and signing guidance; undefined otherwise. */
  readonly editCopy: SubmissionEditCopy | undefined;
} {
  if (!isEdit) {
    return {
      title: t(
        locale,
        isResubmission
          ? "memes.submission.shell.resubmitTitle"
          : "memes.submission.shell.submitTitle"
      ),
      submitLabel: t(
        locale,
        isResubmission
          ? "memes.submission.action.submitNewVersion"
          : "memes.submission.action.submitArtwork"
      ),
      editDescription: undefined,
      editStatus: "",
      editCopy: undefined,
    };
  }
  const closedText = t(locale, "memes.entryEdit.shellDescriptionClosed");
  // Closed for another reason (the entry, the decision): the form's alert
  // gives it, so no time left and no window-closed line.
  let editDescription: string | undefined;
  if (!succeeded) {
    if (minutesLeft === 0) editDescription = closedText;
    else if (!closed)
      editDescription = t(locale, "memes.entryEdit.shellDescription", {
        timeLeft: formatEntryEditTimeLeft(locale, minutesLeft),
      });
  }
  let editStatus = "";
  if (isCheckingEdit) {
    editStatus = t(locale, "memes.entryEdit.checking");
  } else if (!succeeded) {
    // A saved edit announces nothing more about the window.
    editStatus = getWindowStatus(locale, minutesLeft, closed, closedText);
  }
  return {
    title: t(locale, "memes.entryEdit.shellTitle"),
    submitLabel: t(locale, "memes.entryEdit.save"),
    editDescription,
    editStatus,
    editCopy: {
      actionLabels: {
        checking: isCheckingEdit
          ? t(locale, "memes.entryEdit.checkingAction")
          : undefined,
        signing: t(locale, "memes.entryEdit.signingAction"),
        processing: t(locale, "memes.entryEdit.savingAction"),
        success: t(locale, "memes.entryEdit.savedAction"),
        closed: closed ? t(locale, "memes.entryEdit.closedAction") : undefined,
      },
      uploadsInProgress: t(locale, "memes.entryEdit.uploadsInProgress"),
      signingNote: {
        // An edit on the 6529 Network costs a fee: its first line says so,
        // in place of the submission's "No gas fee".
        notice: onNetwork
          ? t(locale, "memes.entryEdit.signing.noticeNetwork")
          : undefined,
        review: t(
          locale,
          onNetwork
            ? "memes.entryEdit.signing.reviewNetwork"
            : "memes.entryEdit.signing.review"
        ),
        wallets: t(locale, "memes.entryEdit.signing.wallets"),
        mismatch: t(locale, "memes.entryEdit.signing.mismatch"),
      },
    },
  };
}

/** How many voters' votes the edit removes, as one sentence. */
export function formatResetVotersMessage(
  locale: SupportedLocale,
  voterCount: number
): string {
  return t(
    locale,
    selectPluralCategory(locale, voterCount) === "one"
      ? "memes.entryEdit.confirm.voters.one"
      : "memes.entryEdit.confirm.voters.other",
    { count: formatInteger(locale, voterCount) }
  );
}
