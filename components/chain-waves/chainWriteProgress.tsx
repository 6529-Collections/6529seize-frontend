"use client";

import { useEffect, useState } from "react";
import { toast, type Id } from "react-toastify";
import {
  showAppToast,
  type AppToastInput,
} from "@/components/utils/toast/AppToast";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { voteStageOf } from "@/lib/chain-waves/heldWrites";
import {
  inBlockWords,
  type InBlockWrite,
} from "@/lib/chain-waves/inBlockWords";

/** Where a write on its way is: at the wallet, or sent to the network. */
type ChainWriteStage = "wallet" | "sending";

/** What a waves write on its way to the 6529 Network shows, from the wallet on. */
export interface ChainWriteProgress {
  /**
   * The wallet is asked, or the write is sent. Other stages a writer
   * reports (getting the write ready, or where a block holds it) change
   * nothing here.
   */
  readonly stage: (stage: string) => void;
  /**
   * A block holds the write: it is in. A vote passes its `amount`: taken
   * back to 0, it is removed.
   */
  readonly done: (amount?: number) => void;
  /**
   * A vote of `amount` that already was the vote on `dropId`: nothing was
   * sent.
   */
  readonly unchanged: (dropId: string, amount: number) => void;
  /** The write stopped: the caller says why. */
  readonly stop: () => void;
}

const STAGE_KEY = {
  wallet: "chainIdentity.waves.write.stage.wallet",
  sending: "chainIdentity.waves.write.stage.sending",
} as const;

/** How long "Sending" shows before the line counts the wait for a block. */
const SENDING_MS = 5_000;
const TICK_MS = 1_000;

const isStage = (stage: string): stage is ChainWriteStage =>
  stage === "wallet" || stage === "sending";

/**
 * The line while a signed write waits for a block: "Sending" for its
 * first seconds, then the wait for a block with the seconds since it was
 * sent, counted up each second.
 */
function SendingLine({
  locale,
  sentAt,
}: {
  readonly locale: SupportedLocale;
  readonly sentAt: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const elapsed = now - sentAt;
  // A timer: its count isn't read out each second.
  return (
    <span role="timer" aria-live="off">
      {elapsed < SENDING_MS
        ? t(locale, STAGE_KEY.sending)
        : t(locale, "chainIdentity.waves.write.stage.block", {
            seconds: String(Math.floor(elapsed / 1000)),
          })}
    </span>
  );
}

/**
 * The last write's done toast ("in", "removed", "already"): a write's done
 * takes its place, so writes sent one after another (taking back several
 * votes at once) don't queue a done toast each. A write's own steps take
 * the place of its own earlier step only: no write hides another write's
 * wallet line or its "in".
 */
let lastDone: Id | null = null;

/**
 * One toast per write that follows it: waiting for the wallet, sent and
 * waiting for a block (with the seconds it has waited), then in (or, for a
 * vote taken back, removed), with the note until its block is final. Each
 * step takes the last one's place. A vote also says that voting again
 * replaces it.
 */
export function startChainWriteProgress(
  locale: SupportedLocale,
  write: InBlockWrite
): ChainWriteProgress {
  let shown: Id | null = null;
  let current: ChainWriteStage | null = null;
  /** Shows a step of this write; `final`: its done, in place of the last. */
  const show = (input: AppToastInput, final = false) => {
    if (shown !== null) {
      toast.dismiss(shown);
    }
    if (final && lastDone !== null && lastDone !== shown) {
      toast.dismiss(lastDone);
    }
    shown = showAppToast(input);
    if (final) {
      lastDone = shown;
    }
  };
  const words = inBlockWords(locale);
  const again =
    write === "vote" ? t(locale, "chainIdentity.waves.vote.again") : null;
  const noteFor = (inBlock: boolean): string =>
    [inBlock ? words.note : null, again]
      .filter((part) => part !== null)
      .join(" ");
  return {
    stage: (stage) => {
      if (!isStage(stage) || stage === current) {
        return;
      }
      current = stage;
      show({
        type: "info",
        message:
          stage === "sending" ? (
            <SendingLine locale={locale} sentAt={Date.now()} />
          ) : (
            t(locale, STAGE_KEY.wallet)
          ),
        autoClose: false,
      });
    },
    done: (amount) => {
      if (write === "vote" && amount === 0) {
        show(
          {
            type: "success",
            title: t(locale, "chainIdentity.waves.vote.removed"),
            description: words.note,
          },
          true
        );
        return;
      }
      show(
        {
          type: "success",
          title: t(locale, "chainIdentity.waves.write.in", {
            write: words.write(write),
          }),
          // An entry shows in the wave's lists only once its block is
          // final: the note says so, or a missing entry reads as lost.
          description: write === "entry" ? words.entryNote : noteFor(true),
        },
        true
      );
    },
    unchanged: (dropId, amount) => {
      // Already the vote: the note too while that vote's block isn't final.
      const shownStage = voteStageOf(dropId);
      const inBlock =
        shownStage?.stage === "in_block" && shownStage.amount === amount;
      if (amount === 0) {
        // Taking back a vote already taken back.
        show(
          {
            type: "info",
            title: t(locale, "chainIdentity.waves.vote.alreadyRemoved"),
            ...(inBlock ? { description: words.note } : {}),
          },
          true
        );
        return;
      }
      const description = noteFor(inBlock);
      show(
        {
          type: "info",
          title: t(locale, "chainIdentity.waves.vote.already"),
          ...(description === "" ? {} : { description }),
        },
        true
      );
    },
    stop: () => {
      if (shown === null) {
        return;
      }
      toast.dismiss(shown);
      if (lastDone === shown) {
        lastDone = null;
      }
      shown = null;
    },
  };
}
