import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { getStructuredApiErrorCode } from "@/services/api/common-api";

/**
 * How long after submitting an artist may edit a decision entry. The backend
 * enforces the same 15 minutes from the entry's submitted_at, by its own
 * clock; the website only hides the action and shows the time left.
 */
export const ENTRY_EDIT_WINDOW_MS = 15 * 60_000;

/** When the edit window closes (exclusive), from the moment of submitting. */
export const getEntryEditDeadline = (submittedAt: number): number | null =>
  Number.isFinite(submittedAt) ? submittedAt + ENTRY_EDIT_WINDOW_MS : null;

/**
 * Which form the submission modal shows: an edit of `sourceDrop`'s entry, a
 * resubmission of it, or a new submission; and an edit's window deadline.
 */
export const getSubmissionMode = (
  sourceDrop: { readonly created_at: number } | undefined,
  editing: boolean
): {
  readonly isEdit: boolean;
  readonly isResubmission: boolean;
  readonly editDeadline: number | null;
} => {
  if (!sourceDrop)
    return { isEdit: false, isResubmission: false, editDeadline: null };
  if (!editing)
    return { isEdit: false, isResubmission: true, editDeadline: null };
  return {
    isEdit: true,
    isResubmission: false,
    editDeadline: getEntryEditDeadline(sourceDrop.created_at),
  };
};

/** Whole minutes left, rounded up; 0 once the window has closed. */
export const getEntryEditMinutesLeft = (
  deadline: number | null,
  now: number
): number =>
  deadline === null || now >= deadline
    ? 0
    : Math.ceil((deadline - now) / 60_000);

export function formatEntryEditTimeLeft(
  locale: SupportedLocale,
  minutes: number
): string {
  return t(
    locale,
    selectPluralCategory(locale, minutes) === "one"
      ? "memes.entryEdit.minutesLeft.one"
      : "memes.entryEdit.minutesLeft.other",
    { count: formatInteger(locale, minutes) }
  );
}

const EDIT_ERROR_MESSAGE_KEYS: Readonly<Record<string, MessageKey>> = {
  COMPETITION_ENTRY_EDIT_WINDOW_CLOSED: "memes.entryEdit.error.windowClosed",
  COMPETITION_ENTRY_EDIT_NOT_AUTHOR: "memes.entryEdit.error.notAuthor",
  COMPETITION_ENTRY_EDIT_NOT_ACTIVE: "memes.entryEdit.error.notActive",
  COMPETITION_ENTRY_EDIT_WAVE_MOVED: "memes.entryEdit.error.waveMoved",
};

/** The message for the backend's refusal of an edit, or null for any other error. */
export const getEntryEditErrorMessageKey = (
  error: unknown
): MessageKey | null => {
  const code = getStructuredApiErrorCode(error);
  return code ? (EDIT_ERROR_MESSAGE_KEYS[code] ?? null) : null;
};
