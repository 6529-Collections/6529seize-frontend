import "@/i18n/namespaces/entry-edit";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { formatEntryEditTimeLeft } from "./entryEditMessages";

/** Title, submit label and edit-window copy of the Memes submission form. */
export function getSubmissionFormCopy({
  locale,
  isEdit,
  isResubmission,
  minutesLeft,
  succeeded,
  isCheckingEdit,
}: {
  readonly locale: SupportedLocale;
  readonly isEdit: boolean;
  readonly isResubmission: boolean;
  readonly minutesLeft: number;
  readonly succeeded: boolean;
  readonly isCheckingEdit: boolean;
}): {
  readonly title: string;
  readonly submitLabel: string;
  /** Replaces the shell description while editing; undefined otherwise. */
  readonly editDescription: string | undefined;
  /** Polite live announcement while editing. */
  readonly editStatus: string;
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
    };
  }
  const closed = t(locale, "memes.entryEdit.shellDescriptionClosed");
  let editDescription: string | undefined;
  if (!succeeded) {
    editDescription =
      minutesLeft > 0
        ? t(locale, "memes.entryEdit.shellDescription", {
            timeLeft: formatEntryEditTimeLeft(locale, minutesLeft),
          })
        : closed;
  }
  let editStatus = "";
  if (isCheckingEdit) {
    editStatus = t(locale, "memes.entryEdit.checking");
  } else if (minutesLeft === 0) {
    editStatus = closed;
  } else if (minutesLeft <= 2) {
    // Announced as the window nears its end, not every minute.
    editStatus = formatEntryEditTimeLeft(locale, minutesLeft);
  }
  return {
    title: t(locale, "memes.entryEdit.shellTitle"),
    submitLabel: t(locale, "memes.entryEdit.save"),
    editDescription,
    editStatus,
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
