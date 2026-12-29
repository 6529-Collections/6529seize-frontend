"use client";

import "@/i18n/namespaces/chain-identity";
import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import { useCompetition } from "@/contexts/CompetitionContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import {
  entriesLeft,
  entriesToCount,
  needsMoreThanOne,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import { competitionScope } from "@/services/api/competitions-api";
import { stageWords } from "./chainDecisionSteps";
import { COMPETITION_BUTTON } from "./CompetitionState";
import { useChainResultCount } from "./useChainResultCount";
import { FOCUS_TARGET_CLASS, useFocusFallback } from "./useFocusFallback";

/**
 * A decision's result that is waiting to be counted on the 6529 Network,
 * where pausing and resuming wait for it, and the action that counts it.
 * The chain counts a due result only when someone asks; until then it
 * refuses a pause, a resume or a disqualification. Counting is one wallet
 * signature with a fee, said in its dialog. A large result can take more
 * than one count, and the line says how far it has got. When where the
 * result stands can't be read, it says so and offers to read it again.
 */

const WAIT_TIME: Intl.DateTimeFormatOptions = { timeStyle: "short" };

/** How far a count under way has got, or null before one starts. */
export function countProgress(
  locale: SupportedLocale,
  head: ChainSettlement | null
): string | null {
  return head !== null && head.due && head.scored > 0
    ? t(locale, "chainIdentity.waves.settle.progress", {
        scored: formatInteger(locale, head.scored),
        total: formatInteger(locale, head.activeEntries),
      })
    : null;
}

/**
 * That the result needs more than one count, and about how many, each
 * signed and paid on its own; null when one does it, when the gateway
 * doesn't say how many entries one count takes, or when no result is due.
 * Once a count closes the result, the read gives the next one, which
 * isn't due and has nothing counted yet.
 */
export function countsNeeded(
  locale: SupportedLocale,
  head: ChainSettlement | null
): string | null {
  if (head?.due !== true) {
    return null;
  }
  if (head.perRequest === null || !needsMoreThanOne(head)) {
    return null;
  }
  const left = entriesLeft(head);
  const perCount = entriesToCount(head);
  return t(locale, "chainIdentity.waves.settle.more", {
    left: formatInteger(locale, left),
    count: formatInteger(locale, perCount),
    counts: formatInteger(locale, Math.ceil(left / perCount)),
  });
}

/** That a count sent from this browser waits for a block, until when. */
export const countSentLine = (locale: SupportedLocale, until: number) =>
  t(locale, "chainIdentity.waves.settle.waitSent", {
    time: formatDate(locale, until, WAIT_TIME),
  });

export default function ChainResultCount({
  decisionId,
  onCounted,
}: {
  readonly decisionId: Hex;
  /** Reads the decision again once a count is in a block. */
  readonly onCounted: () => Promise<unknown>;
}) {
  const { competition } = useCompetition();
  const locale = useBrowserLocale();
  const state = useChainResultCount({
    decisionId,
    scope: competition.wave_id,
    queryScope: competitionScope({
      waveId: competition.wave_id,
      competitionId: competition.id,
    }),
    onCounted,
  });
  const { head, stage, error, note, sentUntil } = state;
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<{ occurrence: number } | undefined>();
  const busy = stage !== null;
  const action = t(locale, "chainIdentity.waves.settle.action");
  const progress = countProgress(locale, head);
  const more = countsNeeded(locale, head);
  const firstLine = useRef<HTMLParagraphElement>(null);
  const countButton = useRef<HTMLButtonElement>(null);
  const waitLine = useRef<HTMLParagraphElement>(null);
  const keepFocus = useFocusFallback();
  // Set when a count closes the dialog, until the focus after it is done.
  const countClosed = useRef(false);

  const begin = () => {
    state.clear();
    setShown(head === null ? undefined : { occurrence: head.occurrence });
    setOpen(true);
  };

  const run = async () => {
    // Counted, or sent and still able to land: the dialog closes either way.
    if ((await state.count(shown)) !== "failed") {
      countClosed.current = true;
      setOpen(false);
    }
  };

  // Once a count closes its dialog, Headless UI gives focus back to where
  // it was before the dialog opened. When the count took the count button
  // away, focus moves on from there a frame later: to the wait line, or to
  // the first line.
  useEffect(() => {
    if (open || !countClosed.current) {
      return;
    }
    countClosed.current = false;
    const frame = requestAnimationFrame(() => {
      if (countButton.current?.isConnected !== true) {
        (waitLine.current ?? firstLine.current)?.focus();
      }
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [open]);

  return (
    <div className="tw-flex tw-max-w-xs tw-flex-col tw-items-start tw-gap-2">
      <p
        ref={firstLine}
        tabIndex={-1}
        className={`tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400 ${FOCUS_TARGET_CLASS}`}
      >
        {t(locale, "chainIdentity.waves.decisionAdmin.waitCounting")}
        {progress !== null && ` ${progress}`}
      </p>
      {state.readFailed && (
        <>
          <p
            role="alert"
            className="tw-m-0 tw-text-xs tw-leading-5 tw-text-red"
          >
            {t(locale, "chainIdentity.waves.settle.readFailed")}
          </p>
          <button
            type="button"
            className={`${COMPETITION_BUTTON} aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-50`}
            disabled={busy}
            // While the read again is out, it says so and takes no press.
            // It isn't disabled, so it keeps focus.
            aria-disabled={state.rereading ? true : undefined}
            aria-busy={state.rereading ? true : undefined}
            onClick={state.reread}
            // Once a read again succeeds, this goes: focus moves to the
            // count, or, when none is offered, to the first line. When it
            // fails, this stays, with focus.
            onFocus={(event) => {
              keepFocus(event.currentTarget, [countButton, firstLine]);
            }}
          >
            {t(
              locale,
              state.rereading
                ? "chainIdentity.waves.settle.retrying"
                : "chainIdentity.retry"
            )}
          </button>
          {/* On the page with "Try again", so a screen reader says the line
              when a read again fails too. Empty, it takes no place in the
              layout. */}
          <p
            role="status"
            className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400 empty:tw-absolute"
          >
            {state.readFailedAgain &&
              t(locale, "chainIdentity.waves.settle.readFailedAgain")}
          </p>
        </>
      )}
      {/* Always on the page, so a screen reader says the line once it
          appears, even when a count sent from another page holds this one.
          Empty, it takes no place in the layout. */}
      <div role="status" className="empty:tw-absolute">
        {sentUntil !== null && (
          <p
            ref={waitLine}
            tabIndex={-1}
            className={`tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400 ${FOCUS_TARGET_CLASS}`}
          >
            {countSentLine(locale, sentUntil)}
          </p>
        )}
      </div>
      {state.canCount && (
        <button
          ref={countButton}
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy}
          onClick={begin}
          // When this goes while it has focus, as a hold takes it away,
          // focus moves to the wait line, or, with none, to the first line.
          onFocus={(event) => {
            keepFocus(event.currentTarget, [waitLine, firstLine]);
          }}
        >
          {action}
        </button>
      )}
      {note !== null && !open && (
        <p role="status" className="tw-m-0 tw-text-xs tw-text-iron-300">
          {note}
        </p>
      )}
      {open && (
        <MobileWrapperConfirmationDialog
          isConfirming={busy}
          confirmVariant="primary"
          isOpen
          title={t(locale, "competitions.confirmAction", {
            action,
            title: competition.title,
          })}
          message={t(locale, "chainIdentity.waves.settle.text")}
          confirmText={t(locale, "competitions.confirm")}
          cancelText={t(locale, "competitions.dismiss")}
          onClose={() => {
            if (!busy) setOpen(false);
          }}
          onConfirm={() => {
            void run();
          }}
        >
          {more !== null && (
            <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
              {more}
            </p>
          )}
          {stage !== null && (
            <p
              aria-live="polite"
              className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300"
            >
              {stageWords(locale, stage)}
            </p>
          )}
          {state.fee !== null && (
            <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
              {state.fee}
            </p>
          )}
          {error !== null && (
            <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-red">
              {error}
            </p>
          )}
        </MobileWrapperConfirmationDialog>
      )}
    </div>
  );
}
