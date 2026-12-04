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

/** Which write a record is, for the refusal sentences that differ by write. */
const WRITE_OF: Readonly<
  Record<string, "vote" | "ballot" | "rating" | "entry" | "withdrawal">
> = {
  VoteSet: "vote",
  PollBallotSet: "ballot",
  RatingSet: "rating",
  SubmissionCreate: "entry",
  SubmissionWithdraw: "withdrawal",
};

/**
 * What to tell the sender when a write a block took moves on, or null
 * when nothing is said (final: the write already shows as done).
 */
export async function inBlockNotice(
  locale: SupportedLocale,
  record: InBlockRecord,
  previous: InBlockPhase,
  nowMs: number
): Promise<AppToastInput | null> {
  const { IN_BLOCK_WORDS } = await import("@/lib/chain-waves/inBlock");
  switch (record.phase) {
    case "waiting":
      return {
        type: "warning",
        title: IN_BLOCK_WORDS.waiting,
        description:
          nowMs < record.expiresAt
            ? IN_BLOCK_WORDS.notKeptUntil(
                formatDate(locale, record.expiresAt, EXPIRY_TIME)
              )
            : IN_BLOCK_WORDS.notKept,
      };
    case "lapsed":
      return { type: "warning", message: IN_BLOCK_WORDS.notKeptLapsed };
    case "in_block":
      // Back in a block after one that wasn't kept.
      return previous === "waiting"
        ? {
            type: "success",
            title: IN_BLOCK_WORDS.done,
            description: IN_BLOCK_WORDS.finalSoon,
          }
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
        WRITE_OF[record.primaryType] ?? "vote"
      );
      return {
        type: "error",
        title: "Failed",
        ...(reason === null ? {} : { description: reason }),
      };
    }
    case "final":
      return null;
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
