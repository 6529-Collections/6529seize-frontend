import type { DropMutationBody } from "./drop-submission.types";

type DropModeSubmitCallbacks = Pick<DropMutationBody, "onSuccess" | "onError">;

/**
 * In drop mode with a way back to chat: a sent drop leaves drop mode, and a
 * duplicate identity submission is handled by the caller.
 */
export const getDropModeSubmitCallbacks = ({
  isDropMode,
  canExitDropMode,
  handleDropModeChange,
  handleDuplicateIdentitySubmissionError,
}: {
  readonly isDropMode: boolean;
  readonly canExitDropMode: boolean;
  readonly handleDropModeChange: (newIsDropMode: boolean) => void;
  readonly handleDuplicateIdentitySubmissionError: (error: unknown) => void;
}): DropModeSubmitCallbacks => {
  if (!isDropMode || !canExitDropMode) {
    return {
      onSuccess: undefined,
      onError: undefined,
    };
  }

  return {
    onSuccess: () => handleDropModeChange(false),
    onError: handleDuplicateIdentitySubmissionError,
  };
};
