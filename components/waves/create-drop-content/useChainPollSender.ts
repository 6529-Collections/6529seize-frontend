"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useContext, useRef, useState } from "react";
import { toast } from "react-toastify";
import { WagmiContext } from "wagmi";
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
import type { DropMutationBody } from "./drop-submission.types";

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
  "Your poll was sent to the 6529 Network but isn't in a block yet. Your message is posted. The poll shows on it if a block takes it in the next few minutes.";
const MESSAGE_NOT_POSTED =
  "Your poll is on the 6529 Network, but its message wasn't posted. Send it again without changing it or leaving this page, and the same poll goes with it.";
const MESSAGE_REFUSED_TITLE = "Your poll's message wasn't posted.";
const MESSAGE_REFUSED =
  "The poll is on the 6529 Network. Post its message again and the same poll goes with it, with no new fee.";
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
 * The message's text, which the poll document keeps as its question.
 * @api
 */
export const pollQuestionOf = (drop: ApiCreateDropRequest): string =>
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
 * What a poll is, for a send of the same draft again: the poll made for
 * it, whose message wasn't posted, goes with it instead of a second poll.
 */
const pollKeyOf = (drop: ApiCreateDropRequest): string =>
  JSON.stringify([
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
  /** Its draft (pollKeyOf), for the draft's next send. */
  readonly key: string;
  readonly receipt: ChainPollReceipt;
}

/**
 * The poll already made for a draft, for its next send: the one kept
 * last, or one whose message 6529.io refused. Null when none was made.
 */
function keptPollFor(
  key: string,
  latest: MadePoll | null,
  refused: ReadonlySet<MadePoll>
): MadePoll | null {
  if (latest?.key === key) {
    return latest;
  }
  return Array.from(refused).find((kept) => kept.key === key) ?? null;
}

interface PollMessageQueue {
  readonly queueDrop: (body: DropMutationBody) => boolean;
  readonly setToast: (input: AppToastInput) => void;
  /** The poll made whose message isn't posted, for its draft's next send. */
  readonly madeRef: { current: MadePoll | null };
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
 * (offerPostAgain). The caller's own failure handling runs as before.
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
      offerPostAgain(queue, body, made, attempt);
      return body.onError?.(error);
    },
  });
}

/**
 * The toast for a poll's message 6529.io refused: its action queues the
 * same message (same pointer rows, same client_drop_id) with no new poll,
 * once, unless the draft has posted it since. Another poll sent in between
 * doesn't take it away.
 */
function offerPostAgain(
  queue: PollMessageQueue,
  body: DropMutationBody,
  made: MadePoll,
  attempt: number
): void {
  const toastId = `chain-poll-message-${made.receipt.pollId.toLowerCase()}-${attempt}`;
  queue.refused.add(made);
  queue.madeRef.current = made;
  queue.setToast({
    type: "warning",
    title: MESSAGE_REFUSED_TITLE,
    description: MESSAGE_REFUSED,
    action: {
      label: POST_AGAIN,
      onClick: () => {
        toast.dismiss(toastId);
        if (!queue.refused.delete(made)) {
          return;
        }
        if (queue.madeRef.current === made) {
          queue.madeRef.current = null;
        }
        // Its first copy on the page was removed when it was refused.
        const again = { ...body, dropId: null };
        if (!queuePollMessage(queue, again, made, attempt + 1)) {
          offerPostAgain(queue, again, made, attempt + 1);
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
  const reason = chainWriteFailure(locale, error, "", "poll");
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
 * go to the 6529 Network here, or when the writer would go on.
 */
export function useChainPollDraftRefusal(): (
  drop: Pick<ApiCreateDropRequest, "poll" | "drop_type">
) => string | null {
  const active = useChainPollsActive();
  const inDesktop = useIsDesktopBrowserWallet();
  return useCallback(
    (drop) => {
      const poll = drop.poll;
      if (!active || !poll || !isChatPollDrop(drop)) {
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
    [active, inDesktop]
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
  // A poll made whose message wasn't posted, for the next send of its draft.
  const madeRef = useRef<MadePoll | null>(null);
  // Polls whose message 6529.io refused, until they are posted again.
  const refusedRef = useRef<Set<MadePoll>>(new Set());
  const [stage, setStage] = useState<ChainEntryStage | null>(null);

  const run = useCallback(
    async (body: DropMutationBody): Promise<boolean> => {
      const poll = body.drop.poll;
      // The wave, by 6529.io's id.
      const waveId = body.drop.wave_id;
      const key = pollKeyOf(body.drop);
      const made = keptPollFor(key, madeRef.current, refusedRef.current);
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
        { queueDrop, setToast, madeRef, refused: refusedRef.current },
        body,
        madePoll
      );
      if (!queued) {
        // The draft stays, and its next send posts this poll's message.
        madeRef.current = madePoll;
        setToast({ message: MESSAGE_NOT_POSTED, type: "warning" });
        return false;
      }
      // Another draft's kept poll stays kept for that draft.
      if (madeRef.current === madePoll) {
        madeRef.current = null;
      }
      // A Post again toast for this poll's message posts nothing more.
      refusedRef.current.delete(madePoll);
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
