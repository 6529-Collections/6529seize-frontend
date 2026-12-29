import { useCallback } from "react";
import type { useUnreadDividerOptional } from "@/contexts/wave/UnreadDividerContext";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { DropMutationBody } from "./drop-submission.types";
import { isChatPollDrop, useChainPollSender } from "./useChainPollSender";

/**
 * Sends a drop the composer accepted. The move to the 6529 Network refuses
 * it first when it pauses it; an entry then goes to the 6529 Network once
 * entries do, a chat message's new poll once new polls do (its message
 * follows through the queue, useChainPollSender), and anything else joins
 * 6529.io's send queue. Once it is accepted the composer clears the unread
 * divider and the reply target, marks a chat post sent and closes the
 * keyboard after a drop; for a poll, once the poll is made, so a declined
 * wallet prompt or a refusal leaves the draft as it was. Returns the
 * sender and where a poll on its way stands.
 */
export function useDropEnqueue({
  refusePausedDrop,
  sendChainEntry,
  queueDrop,
  onDropAddedToQueue,
  onReplyQueuedWithDraft,
  markChatSubmitted,
  unreadDividerContext,
}: {
  readonly refusePausedDrop: (dropRequest: DropMutationBody) => boolean;
  readonly sendChainEntry:
    | ((dropRequest: DropMutationBody) => false | Promise<boolean>)
    | null;
  readonly queueDrop: (dropRequest: DropMutationBody) => boolean;
  readonly onDropAddedToQueue: () => void;
  readonly onReplyQueuedWithDraft?: (() => void) | undefined;
  readonly markChatSubmitted: () => void;
  readonly unreadDividerContext: ReturnType<typeof useUnreadDividerOptional>;
}) {
  const { stage: chainPollStage, send: sendChainPoll } = useChainPollSender({
    queueDrop,
  });
  const onDropEnqueued = useCallback(
    (dropRequest: DropMutationBody) => {
      unreadDividerContext?.setUnreadDividerSerialNo(null);
      if (dropRequest.hasUnsentReplyText?.()) {
        onReplyQueuedWithDraft?.();
      } else {
        onDropAddedToQueue();
      }
      if (dropRequest.drop.drop_type === ApiDropType.Chat) {
        markChatSubmitted();
      } else if (document.activeElement instanceof HTMLElement) {
        // Close the keyboard after a drop.
        document.activeElement.blur();
      }
    },
    [
      markChatSubmitted,
      onDropAddedToQueue,
      onReplyQueuedWithDraft,
      unreadDividerContext,
    ]
  );

  const enqueueDrop = useCallback(
    (dropRequest: DropMutationBody): boolean | Promise<boolean> => {
      if (refusePausedDrop(dropRequest)) return false;
      if (sendChainPoll && isChatPollDrop(dropRequest.drop)) {
        // The answer says when the poll's message was queued, once the
        // poll was made there; the composer moves on only then.
        const made = sendChainPoll(dropRequest);
        return made === false
          ? false
          : made.then((ok) => {
              if (ok) {
                onDropEnqueued(dropRequest);
              }
              return ok;
            });
      }
      const isEntry = dropRequest.drop.drop_type !== ApiDropType.Chat;
      // The answer says when an entry went out to the 6529 Network.
      const accepted =
        sendChainEntry && isEntry
          ? sendChainEntry(dropRequest)
          : queueDrop(dropRequest);
      if (accepted === false) {
        return false;
      }
      onDropEnqueued(dropRequest);
      return accepted;
    },
    [onDropEnqueued, queueDrop, refusePausedDrop, sendChainEntry, sendChainPoll]
  );
  return { enqueueDrop, chainPollStage };
}
