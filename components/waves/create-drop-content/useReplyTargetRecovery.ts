import { useMemo } from "react";
import type { ReplyTargetRecovery } from "./useCreateDropSubmission";

/**
 * What the submission needs to put a draft back after a failed send: its
 * poll, metadata and mentions, and the parent's reply callbacks.
 */
export function useReplyTargetRecovery({
  locale,
  pollDraft,
  setMetadata,
  setPollDraftState,
  onReplyTargetUnavailable,
  onRestoreReplyTarget,
  restoreMentionedEntities,
}: ReplyTargetRecovery): ReplyTargetRecovery {
  return useMemo(
    () => ({
      locale,
      pollDraft,
      setMetadata,
      setPollDraftState,
      onReplyTargetUnavailable,
      onRestoreReplyTarget,
      restoreMentionedEntities,
    }),
    [
      locale,
      onReplyTargetUnavailable,
      onRestoreReplyTarget,
      pollDraft,
      restoreMentionedEntities,
      setMetadata,
      setPollDraftState,
    ]
  );
}
