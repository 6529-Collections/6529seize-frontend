"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useRef, useState } from "react";
import { toast } from "react-toastify";
import { WagmiContext, type Config } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useAuth } from "@/components/auth/Auth";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { useWavesMoveWriteCheck } from "@/components/waves-move/WavesMoveScope";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainPollsActive } from "@/hooks/useWavesMovePhase";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { ChainEntryStage } from "@/lib/chain-waves/entryWriters";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import {
  CHAIN_POLL_DOCUMENT_METADATA_KEY,
  CHAIN_POLL_METADATA_KEY,
} from "@/lib/chain-waves/pollOps";
import {
  chainPollDraftRefusal,
  ChainPollPendingError,
  writeChainPollCreate,
  type ChainPollReceipt,
} from "@/lib/chain-waves/pollWriters";
import { wavesMoveWriteRefusal } from "@/lib/waves-move/writeCheck";
import {
  getStructuredApiErrorCode,
  getStructuredApiErrorStatus,
} from "@/services/api/common-api";
import { PROFILE_SUSPENDED_ERROR_CODE } from "@/services/api/content-moderation-api";
import { getDropSubmissionErrorContent } from "./drop-submission-error.helpers";
import type { DropMutationBody } from "./drop-submission.types";
import { isReplyTargetUnavailableError } from "./reply-target-unavailable";

/** The composer's first line while a poll is made. */
export const CHAIN_POLL_PREPARING = "Getting your poll ready.";
/** The title of a toast for a poll the 6529 Network didn't make. */
export const CHAIN_POLL_FAILED = "Couldn't make this poll on the 6529 Network.";
const POLL_STILL_HERE = "Your poll is still here.";
const POLL_KEPT = `Nothing was sent. ${POLL_STILL_HERE}`;
/** A refusal that already says nothing went out (pollWriters.ts). */
const SAYS_NOTHING_WENT = /Nothing was (?:signed|sent)\./;
const POLL_IN_FLIGHT =
  "Your last poll is still on its way. Wait for it before you send another.";
const POLL_DONE_NOTE =
  "Final in a few minutes. Then it shows on your message the next time the wave loads.";
const POLL_PENDING =
  "Your poll was sent to the 6529 Network but isn't in a block yet. Your message is on its way. The poll shows on it if a block takes it within the hour.";
const MESSAGE_NOT_POSTED =
  "Your poll is on the 6529 Network, but its message wasn't posted. Send it again without changing it or leaving this page, and the same poll goes with it.";
const MESSAGE_REFUSED_TITLE = "Your poll's message wasn't posted.";
const MESSAGE_REFUSED =
  "The poll is on the 6529 Network. Post its message again and the same poll goes with it, with no new fee.";
const MESSAGE_IN_DRAFT =
  "The poll is on the 6529 Network, and its message is back in the composer. Send it unchanged before you leave the page, and the same poll goes with it, with no new fee.";
const POST_AGAIN = "Post again";

/**
 * 6529.io links a poll to its message once its index has read the final
 * block (once a minute) and its mirror has run after it (once a minute
 * too). The Polls tab refetches at the usual time after the block is
 * final, and again at this one.
 */
const POLL_LINK_REFRESH_MS = 150_000;

const POINTER_KEYS: ReadonlySet<string> = new Set([
  CHAIN_POLL_METADATA_KEY,
  CHAIN_POLL_DOCUMENT_METADATA_KEY,
]);

/**
 * What a poll's draft is told apart by: its wave, its text and its poll,
 * before or after its media is uploaded.
 */
type PollDraft = Pick<ApiCreateDropRequest, "wave_id" | "poll"> & {
  readonly parts: ReadonlyArray<{ readonly content?: string | null }>;
};

/**
 * The message's text, which the poll document keeps as its question.
 * @api
 */
export const pollQuestionOf = (drop: Pick<PollDraft, "parts">): string =>
  drop.parts
    .map((part) => part.content?.trim() ?? "")
    .filter((content) => content !== "")
    .join("\n\n");

/** Whether a drop is a chat message carrying a new poll. */
export const isChatPollDrop = (
  drop: Pick<ApiCreateDropRequest, "poll" | "drop_type">
): boolean =>
  !!drop.poll && (drop.drop_type ?? ApiDropType.Chat) === ApiDropType.Chat;

/** The same drop without its poll. */
export function withoutPoll<T extends Pick<ApiCreateDropRequest, "poll">>(
  drop: T
): T {
  const copy: T = { ...drop };
  delete copy.poll;
  return copy;
}

/** The same message as a post of its own, not a reply. */
const withoutReply = (drop: ApiCreateDropRequest): ApiCreateDropRequest => {
  const { reply_to: _replyTo, ...post } = drop;
  return post;
};

/**
 * The chat message 6529.io posts for a poll made on the 6529 Network: the
 * same message without its `poll`, naming the poll and its document.
 * @api
 */
export function messageNamingPoll(
  drop: ApiCreateDropRequest,
  receipt: ChainPollReceipt
): ApiCreateDropRequest {
  return {
    ...withoutPoll(drop),
    metadata: [
      // 6529.io reserves the keys in any case, as its database compares them.
      ...drop.metadata.filter(
        (row) => !POINTER_KEYS.has(row.data_key.trim().toLowerCase())
      ),
      {
        data_key: CHAIN_POLL_METADATA_KEY,
        data_value: receipt.pollId.toLowerCase(),
      },
      {
        data_key: CHAIN_POLL_DOCUMENT_METADATA_KEY,
        data_value: receipt.documentCid.toLowerCase(),
      },
    ],
  };
}

/**
 * The wallet that would sign a poll now, in lower case, or null with none.
 * A poll's document names its author, and 6529.io links a poll only to a
 * message by that author, so a poll made is kept for its own wallet.
 */
function signingWalletOf(config: Config | undefined): string | null {
  const address = config === undefined ? undefined : getAccount(config).address;
  return address?.toLowerCase() ?? null;
}

/**
 * What a poll is, for a send of the same draft again by the same wallet:
 * the poll made for it, whose message wasn't posted, goes with it instead
 * of a second poll.
 */
const pollKeyOf = (drop: PollDraft, wallet: string | null): string =>
  JSON.stringify([
    wallet,
    drop.wave_id,
    pollQuestionOf(drop),
    Array.from(drop.poll?.options ?? []),
    drop.poll?.multichoice === true,
    drop.poll?.anonymous === true,
    drop.poll?.only_droppers_can_respond === true,
    drop.poll?.closing_time ?? null,
  ]);

/** A poll made whose message isn't posted yet. */
interface MadePoll {
  /** Its draft and wallet (pollKeyOf), for the draft's next send. */
  readonly key: string;
  readonly receipt: ChainPollReceipt;
}

/**
 * The polls made whose message isn't posted, by their draft and wallet
 * (pollKeyOf), each for its own draft's next send by that wallet from any
 * composer, while the page stays open. The composer's check before the
 * upload reads it too (hasKeptChainPoll).
 */
const keptPolls = new Map<string, MadePoll>();

/**
 * The polls whose message 6529.io refused and that aren't posted again
 * yet, each with its own Post again toast. The toast can outlive the
 * composer that sent the poll, so this is the page's, not the composer's.
 */
const refusedPolls = new Set<MadePoll>();

/**
 * Whether a draft's poll is made on the 6529 Network by this wallet and
 * its message not posted yet. The draft's next send posts that message and
 * signs nothing.
 */
const hasKeptChainPoll = (drop: PollDraft, wallet: string | null): boolean =>
  keptPolls.has(pollKeyOf(drop, wallet));

/** @api Resets the shared store between tests. */
export function resetChainPollsForTests(): void {
  keptPolls.clear();
  refusedPolls.clear();
}

interface PollMessageQueue {
  readonly queueDrop: (body: DropMutationBody) => boolean;
  readonly setToast: (input: AppToastInput) => void;
  readonly locale: SupportedLocale;
  /**
   * The polls made whose message isn't posted, by their draft and wallet
   * (pollKeyOf), each for its own draft's next send.
   */
  readonly kept: Map<string, MadePoll>;
  /**
   * The polls whose message 6529.io refused and that aren't posted again
   * yet, each with its own Post again toast. A poll sent after them leaves
   * them here.
   */
  readonly refused: Set<MadePoll>;
}

/**
 * Queues the chat message naming a poll made on the 6529 Network. 6529.io
 * can still refuse the message after the queue takes it, once the composer
 * has cleared: the poll is then made and paid for, so it is kept for its
 * draft's next send, and a toast offers to post the same message again
 * (offerPostAgain). The caller's own failure handling runs as before, but
 * its toast is left out: the composer has cleared, so its "try again" can
 * only mean Post again, and that toast says why the message was refused.
 * When the composer puts the draft back instead, its next send posts the
 * message, and the toast says so (showMessageInDraft).
 */
function queuePollMessage(
  queue: PollMessageQueue,
  body: DropMutationBody,
  made: MadePoll,
  attempt = 0
): boolean {
  return queue.queueDrop({
    ...body,
    drop: messageNamingPoll(body.drop, made.receipt),
    onError: (error) => {
      const composer = { draftRestored: false };
      try {
        body.onError?.(error, {
          draftRestored: () => {
            composer.draftRestored = true;
          },
        });
      } finally {
        // Also when the composer's handler throws: the paid poll's message
        // keeps a way to be posted.
        if (composer.draftRestored) {
          showMessageInDraft(queue, made, attempt, error);
        } else {
          offerPostAgain(queue, body, made, attempt, error);
        }
      }
      return true;
    },
  });
}

/**
 * Why 6529.io refused a poll's message, when that is more than a failure
 * to try again: the safety check, a suspended identity or a used approval,
 * in the composer's own words (getDropSubmissionErrorContent, with the
 * checks CreateDrop makes). Null otherwise.
 */
function messageRefusalReason(
  locale: SupportedLocale,
  error: unknown
): string | null {
  const status = getStructuredApiErrorStatus(error);
  const code = getStructuredApiErrorCode(error);
  const { description } = getDropSubmissionErrorContent({
    error,
    isContentModerationRejection:
      status === 422 && code === "CONTENT_MODERATION_REJECTED",
    isProfileSuspendedRejection:
      status === 403 && code === PROFILE_SUSPENDED_ERROR_CODE,
    locale,
  });
  if (description === t(locale, "contentModeration.error.retry")) {
    return null;
  }
  return /[.!?]$/.test(description) ? description : `${description}.`;
}

const messageToastId = (made: MadePoll, attempt: number): string =>
  `chain-poll-message-${made.receipt.pollId.toLowerCase()}-${attempt}`;

/** A refusal toast's line, after why 6529.io refused the message if known. */
function withRefusalReason(
  locale: SupportedLocale,
  error: unknown,
  line: string
): string {
  const reason = messageRefusalReason(locale, error);
  return reason === null ? line : `${reason} ${line}`;
}

/**
 * The toast for a poll's message 6529.io refused after the composer put
 * the draft back. It has no action: that draft's next send posts the
 * message, and a Post again as well would leave it to make a new poll.
 */
function showMessageInDraft(
  queue: PollMessageQueue,
  made: MadePoll,
  attempt: number,
  error: unknown
): void {
  queue.kept.set(made.key, made);
  queue.setToast({
    type: "warning",
    title: MESSAGE_REFUSED_TITLE,
    description: withRefusalReason(queue.locale, error, MESSAGE_IN_DRAFT),
    autoClose: false,
    toastId: messageToastId(made, attempt),
  });
}

/**
 * The toast for a poll's message 6529.io refused (`error`), or that the
 * queue refused at once on Post again (null): its action queues the same
 * message (same pointer rows, same client_drop_id) with no new poll, once,
 * unless the draft has posted it since. Another poll sent in between
 * doesn't take it away.
 */
function offerPostAgain(
  queue: PollMessageQueue,
  body: DropMutationBody,
  made: MadePoll,
  attempt: number,
  error: unknown
): void {
  const toastId = messageToastId(made, attempt);
  queue.refused.add(made);
  queue.kept.set(made.key, made);
  queue.setToast({
    type: "warning",
    title: MESSAGE_REFUSED_TITLE,
    description: withRefusalReason(queue.locale, error, MESSAGE_REFUSED),
    action: {
      label: POST_AGAIN,
      onClick: () => {
        toast.dismiss(toastId);
        if (!queue.refused.delete(made)) {
          return;
        }
        if (queue.kept.get(made.key) === made) {
          queue.kept.delete(made.key);
        }
        // Its first copy on the page was removed when it was refused. A
        // reply to a message that is gone is refused the same way each
        // time, so it goes without the reply, as the restored draft does.
        const again = {
          ...body,
          drop: isReplyTargetUnavailableError(error)
            ? withoutReply(body.drop)
            : body.drop,
          dropId: null,
        };
        if (!queuePollMessage(queue, again, made, attempt + 1)) {
          offerPostAgain(queue, again, made, attempt + 1, null);
        }
      },
    },
    autoClose: false,
    toastId,
  });
}

/**
 * The toast for a poll the 6529 Network didn't make, or null when the
 * wallet prompt was declined and the poll is still in the composer. Once
 * the poll was sent, a refusal in a block says its fee was charged, so the
 * toast no longer says nothing was sent; the draft is still in the
 * composer either way.
 */
function failureToast(
  locale: SupportedLocale,
  error: unknown,
  sent: boolean
): AppToastInput | null {
  if (isUserRejectedSigningError(error)) {
    return null;
  }
  const pointer = chainIdentityPointer(locale, error);
  const reason = chainWriteFailure(locale, error, "", "poll", (name) =>
    name === "POLL_COUNT_UNVERIFIED"
      ? t(locale, "wavesMove.pollCountUnverified")
      : undefined
  );
  const kept =
    sent || SAYS_NOTHING_WENT.test(reason) ? POLL_STILL_HERE : POLL_KEPT;
  return {
    type: "error",
    title: CHAIN_POLL_FAILED,
    description:
      pointer ?? [reason, kept].filter((line) => line !== "").join(" "),
    details: chainWriteDetails(error),
  };
}

/**
 * What the poll writer refuses before it reads anything (6529 Desktop, the
 * choices, the close time) in a chat message's new poll, for the composer
 * to say before it uploads the message's media. Null when new polls don't
 * go to the 6529 Network here, when the writer would go on, or when the
 * draft's poll is already made (hasKeptChainPoll): its send signs nothing,
 * so a close time near now doesn't stop its message.
 */
export function useChainPollDraftRefusal(): (
  drop: PollDraft & Pick<ApiCreateDropRequest, "drop_type">
) => string | null {
  const active = useChainPollsActive();
  const inDesktop = useIsDesktopBrowserWallet();
  const config = useContext(WagmiContext);
  return useCallback(
    (drop) => {
      const poll = drop.poll;
      if (
        !active ||
        !poll ||
        !isChatPollDrop(drop) ||
        hasKeptChainPoll(drop, signingWalletOf(config))
      ) {
        return null;
      }
      return chainPollDraftRefusal(
        {
          inDesktop,
          options: Array.from(poll.options),
          closeTime: poll.closing_time,
        },
        Date.now()
      );
    },
    [active, config, inDesktop]
  );
}

interface ChainPollSender {
  /** Where the poll on its way stands, or null with none. */
  readonly stage: ChainEntryStage | null;
  /**
   * Makes the poll of a chat message on the 6529 Network, then posts the
   * message naming it through 6529.io's send queue; null unless new polls
   * go to the 6529 Network here. Answers true once the message is queued,
   * false when the poll wasn't made (the draft stays). Refuses a second
   * poll while one is on its way, and any poll while the page hasn't
   * confirmed the wave's part in the move.
   */
  readonly send: ((body: DropMutationBody) => false | Promise<boolean>) | null;
}

/**
 * The composer's polls in a wave that moved to the 6529 Network: a wave
 * manager's wallet makes the poll there (writeChainPollCreate), in the
 * message's wave, and the chat message follows, naming it, once a block
 * holds the poll. 6529.io shows the poll on the message once its block is
 * final.
 */
export function useChainPollSender({
  queueDrop,
}: {
  readonly queueDrop: (body: DropMutationBody) => boolean;
}): ChainPollSender {
  const active = useChainPollsActive();
  const writeCheck = useWavesMoveWriteCheck();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  const inDesktop = useIsDesktopBrowserWallet();
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const inFlightRef = useRef(false);
  const [stage, setStage] = useState<ChainEntryStage | null>(null);

  const run = useCallback(
    async (body: DropMutationBody): Promise<boolean> => {
      const poll = body.drop.poll;
      // The wave, by 6529.io's id.
      const waveId = body.drop.wave_id;
      const key = pollKeyOf(body.drop, signingWalletOf(config));
      const made = keptPolls.get(key) ?? null;
      let receipt: ChainPollReceipt;
      let inBlock = true;
      // Whether the signed poll went to the 6529 Network.
      let sent = false;
      try {
        if (made !== null) {
          receipt = made.receipt;
        } else if (config === undefined || !poll) {
          throw new Error("No wallet connection");
        } else {
          receipt = await writeChainPollCreate(config, signer(config), {
            waveId,
            scope: waveId,
            question: pollQuestionOf(body.drop),
            options: Array.from(poll.options),
            multichoice: poll.multichoice,
            anonymous: poll.anonymous === true,
            onlyPosters: poll.only_droppers_can_respond === true,
            closeTime: poll.closing_time,
            inDesktop,
            onStage: (next) => {
              if (next === "sending") {
                sent = true;
              }
              setStage(next);
            },
          });
        }
      } catch (error) {
        if (!(error instanceof ChainPollPendingError)) {
          const failure = failureToast(locale, error, sent);
          if (failure) {
            setToast(failure);
          }
          return false;
        }
        // Sent, in no block yet: it may still land, and its id is known.
        receipt = error.receipt;
        inBlock = false;
      }
      const madePoll: MadePoll = made ?? { key, receipt };
      const queued = queuePollMessage(
        {
          queueDrop,
          setToast,
          locale,
          kept: keptPolls,
          refused: refusedPolls,
        },
        body,
        madePoll
      );
      if (!queued) {
        // The draft stays, and its next send posts this poll's message.
        keptPolls.set(key, madePoll);
        setToast({ message: MESSAGE_NOT_POSTED, type: "warning" });
        return false;
      }
      // Other drafts' kept polls stay kept for those drafts.
      if (keptPolls.get(key) === madePoll) {
        keptPolls.delete(key);
      }
      // A Post again toast for this poll's message posts nothing more.
      refusedPolls.delete(madePoll);
      // The wave's Polls tab lists the poll once 6529.io has read its final
      // block and linked it to the message.
      const refreshPolls = () =>
        queryClient.invalidateQueries({
          queryKey: [QueryKey.WAVE_POLLS, { waveId }],
        });
      scheduleIndexRefresh(refreshPolls);
      scheduleIndexRefresh(refreshPolls, POLL_LINK_REFRESH_MS);
      setToast(
        inBlock
          ? {
              type: "success",
              title: inBlockWords(locale).done,
              description: POLL_DONE_NOTE,
            }
          : { message: POLL_PENDING, type: "warning" }
      );
      return true;
    },
    [config, inDesktop, locale, queryClient, queueDrop, setToast, signer]
  );

  const send = useCallback(
    (body: DropMutationBody): false | Promise<boolean> => {
      // As every chain writer: nothing is read or signed on a guess about
      // where the wave's writes go.
      if (writeCheck !== "known") {
        setToast({
          type: "error",
          message: wavesMoveWriteRefusal(locale, writeCheck).message,
        });
        return false;
      }
      if (inFlightRef.current) {
        setToast({ message: POLL_IN_FLIGHT, type: "error" });
        return false;
      }
      inFlightRef.current = true;
      setStage("preparing");
      return run(body).finally(() => {
        inFlightRef.current = false;
        setStage(null);
      });
    },
    [locale, run, setToast, writeCheck]
  );

  return { stage, send: active ? send : null };
}
