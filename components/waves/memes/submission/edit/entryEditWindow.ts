// Pure window math: first-load code (the Edit action's visibility) imports
// only this; copy lives in ./entryEditMessages with the lazy edit UI.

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

/** An edit submit that lost its entry target; it must submit nothing. */
export const isMissingEditTarget = (
  isEdit: boolean,
  editTarget: unknown
): boolean => isEdit && editTarget === undefined;

/** Whole minutes left, rounded up; 0 once the window has closed. */
export const getEntryEditMinutesLeft = (
  deadline: number | null,
  now: number
): number =>
  deadline === null || now >= deadline
    ? 0
    : Math.ceil((deadline - now) / 60_000);
