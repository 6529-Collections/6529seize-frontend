"use client";

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/Auth";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { formatDate } from "@/i18n/format";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import {
  IN_BLOCK_WORDS,
  type InBlockPhase,
  type InBlockRecord,
} from "@/lib/chain-waves/inBlock";

const EXPIRY_TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };

type ChainWavesWrite = "vote" | "ballot" | "rating" | "entry" | "withdrawal";

/** Which write a record is, by its typed-data type. */
const WRITE_OF: Readonly<Record<string, ChainWavesWrite>> = {
  VoteSet: "vote",
  PollBallotSet: "ballot",
  RatingSet: "rating",
  SubmissionCreate: "entry",
  SubmissionWithdraw: "withdrawal",
};

/** The write a notice is about, so a notice on any page says which. */
const WRITE_NAME: Readonly<Record<ChainWavesWrite, string>> = {
  vote: "Your vote",
  ballot: "Your poll answer",
  rating: "Your wave REP",
  entry: "Your entry",
  withdrawal: "Your withdrawal",
};

/**
 * What to tell the sender when a write a block took moves on, or null
 * when nothing is said: a write that was done and is now final already
 * shows as done.
 */
export async function inBlockNotice(
  locale: SupportedLocale,
  record: InBlockRecord,
  previous: InBlockPhase,
  nowMs: number
): Promise<AppToastInput | null> {
  const write = WRITE_OF[record.primaryType];
  const name = write === undefined ? "Your change" : WRITE_NAME[write];
  switch (record.phase) {
    case "waiting":
      return {
        type: "warning",
        title: `${name}: ${IN_BLOCK_WORDS.waiting}`,
        description:
          nowMs < record.expiresAt
            ? IN_BLOCK_WORDS.notKeptUntil(
                formatDate(locale, record.expiresAt, EXPIRY_TIME)
              )
            : IN_BLOCK_WORDS.notKept,
      };
    case "lapsed":
      return {
        type: "warning",
        title: name,
        description: IN_BLOCK_WORDS.notKeptLapsed,
      };
    case "in_block":
      // Back in a block after one that wasn't kept.
      return previous === "waiting"
        ? {
            type: "success",
            title: `${name}: ${IN_BLOCK_WORDS.done}`,
            description: `${IN_BLOCK_WORDS.finalSoon}.`,
          }
        : null;
    case "final":
      // Final straight from waiting (a hidden tab, a sleep, a reload): the
      // last word was its block not kept, so it says it is done.
      return previous === "waiting"
        ? { type: "success", title: `${name}: ${IN_BLOCK_WORDS.done}` }
        : null;
    case "failed": {
      const [{ chainWavesErrorMessage }, { ChainOperationError }] =
        await Promise.all([
          import("./chainWavesErrorMessage"),
          import("@/lib/chain-identity/operation"),
        ]);
      const reason = chainWavesErrorMessage(
        locale,
        new ChainOperationError(
          "failed",
          "The 6529 Network refused this change.",
          record.resultName
        ),
        write ?? "vote"
      );
      return {
        type: "error",
        title: `${name}: Failed`,
        ...(reason === null ? {} : { description: reason }),
      };
    }
  }
}

/**
 * Follows, on every page, the waves writes this browser sent that a block
 * took, until their blocks are final, and tells the sender when one moves
 * on: back to waiting when its block wasn't kept, in a block again, or
 * refused. Only the tab that saw a move tells it; every tab keeps the
 * viewer's own votes over 6529.io's lists until they have them. Inert
 * unless this build sends waves writes to the 6529 Network. Renders
 * nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const said = useRef({ setToast, locale });
  said.current = { setToast, locale };
  useEffect(() => {
    if (!isChainWavesEnabled()) {
      return;
    }
    const stops: (() => void)[] = [];
    let closed = false;
    void Promise.all([
      import("@/lib/chain-waves/inBlockWatch"),
      import("@/lib/chain-waves/voteOverlay"),
    ])
      .then(([{ resumeInBlock, subscribeInBlock }, { startVoteOverlay }]) => {
        if (closed) {
          return;
        }
        stops.push(startVoteOverlay(queryClient));
        const stop = subscribeInBlock((record, previous, local) => {
          if (!local) {
            return;
          }
          void inBlockNotice(
            said.current.locale,
            record,
            previous,
            Date.now()
          ).then((toast) => {
            if (toast !== null) {
              said.current.setToast(toast);
            }
          });
        });
        stops.push(stop);
        resumeInBlock();
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      for (const stop of stops) {
        stop();
      }
    };
  }, [queryClient]);
  return null;
}
