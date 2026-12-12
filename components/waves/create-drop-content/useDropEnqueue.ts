import { useCallback } from "react";
import type { useUnreadDividerOptional } from "@/contexts/wave/UnreadDividerContext";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { DropMutationBody } from "./drop-submission.types";
import { useChainPollSender } from "./useChainPollSender";

/** Whether this send is a chat message carrying a new poll. */
const isChatPoll = (body: DropMutationBody): boolean =>
  !!body.drop.poll &&
  (body.drop.drop_type ?? ApiDropType.Chat) === ApiDropType.Chat;

/**
 * Sends a drop the composer accepted. The move to the 6529 Network refuses
 * it first when it pauses it; an entry then goes to the 6529 Network once
 * entries do, a chat message's new poll once new polls do (its message
 * follows through the queue, useChainPollSender), and anything else joins
 * 6529.io's send queue. Once it is accepted the composer clears the unread
 * divider, marks a chat post sent and closes the keyboard after a drop.
 * Returns the sender and where a poll on its way stands.
 */
export function useDropEnqueue({
  refusePausedDrop,
  sendChainEntry,
  queueDrop,
  onDropAddedToQueue,
  markChatSubmitted,
  unreadDividerContext,
}: {
  readonly refusePausedDrop: (dropRequest: DropMutationBody) => boolean;
  readonly sendChainEntry:
    | ((dropRequest: DropMutationBody) => false | Promise<boolean>)
    | null;
  readonly queueDrop: (dropRequest: DropMutationBody) => boolean;
  readonly onDropAddedToQueue: () => void;
  readonly markChatSubmitted: () => void;
  readonly unreadDividerContext: ReturnType<typeof useUnreadDividerOptional>;
}) {
  const { stage: chainPollStage, send: sendChainPoll } = useChainPollSender({
    queueDrop,
  });
  const onDropEnqueued = useCallback(
    (dropRequest: DropMutationBody) => {
      unreadDividerContext?.setUnreadDividerSerialNo(null);
      onDropAddedToQueue();
      if (dropRequest.drop.drop_type === ApiDropType.Chat) {
        markChatSubmitted();
      } else if (document.activeElement instanceof HTMLElement) {
        // Close the keyboard after a drop.
        document.activeElement.blur();
      }
    },
    [markChatSubmitted, onDropAddedToQueue, unreadDividerContext]
  );

  const enqueueDrop = useCallback(
    (dropRequest: DropMutationBody): boolean | Promise<boolean> => {
      if (refusePausedDrop(dropRequest)) return false;
      const isEntry = dropRequest.drop.drop_type !== ApiDropType.Chat;
      // The answer says when an entry went out to the 6529 Network, or a
      // poll's message was queued once the poll was made there.
      let accepted: boolean | Promise<boolean>;
      if (sendChainEntry && isEntry) {
        accepted = sendChainEntry(dropRequest);
      } else if (sendChainPoll && isChatPoll(dropRequest)) {
        accepted = sendChainPoll(dropRequest);
      } else {
        accepted = queueDrop(dropRequest);
      }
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
