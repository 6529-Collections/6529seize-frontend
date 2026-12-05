"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/Auth";
import type { AppToastInput } from "@/components/utils/toast/AppToast";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { formatDate } from "@/i18n/format";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import type { InBlockPhase, InBlockRecord } from "@/lib/chain-waves/inBlock";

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
  const { IN_BLOCK_WORDS } = await import("@/lib/chain-waves/inBlock");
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
            description: IN_BLOCK_WORDS.finalSoon,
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
 * refused. Inert unless this build sends waves writes to the 6529 Network.
 * Renders nothing.
 */
export default function ChainInBlockNotices() {
  const { setToast } = useAuth();
  const locale = useBrowserLocale();
  const said = useRef({ setToast, locale });
  said.current = { setToast, locale };
  useEffect(() => {
    if (!isChainWavesEnabled()) {
      return;
    }
    let stop: (() => void) | null = null;
    let closed = false;
    void import("@/lib/chain-waves/inBlockWatch")
      .then(({ resumeInBlock, subscribeInBlock }) => {
        if (closed) {
          return;
        }
        stop = subscribeInBlock((record, previous) => {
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
        resumeInBlock();
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, []);
  return null;
}
