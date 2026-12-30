"use client";

import "@/i18n/namespaces/chain-identity";
import { useRef } from "react";
import {
  countProgress,
  countSentLine,
  countsNeeded,
} from "@/components/competitions/ChainResultCount";
import { stageWords } from "@/components/competitions/chainDecisionSteps";
import { COMPETITION_BUTTON } from "@/components/competitions/CompetitionState";
import type { ChainResultCountState } from "@/components/competitions/useChainResultCount";
import {
  FOCUS_TARGET_CLASS,
  useFocusFallback,
} from "@/components/competitions/useFocusFallback";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

/**
 * In the disqualify dialog, when the entry's decision has a result waiting
 * to be counted: the chain refuses the disqualification until it is, so
 * this says so and offers to count it here, with what counting does and
 * who pays. Once it is counted, it says to disqualify the entry now; if
 * where the result stands can't be read, it says so and offers to read it
 * again.
 */
export default function ChainDisqualifyCount({
  state,
}: {
  readonly state: ChainResultCountState;
}) {
  const locale = useBrowserLocale();
  const { head, stage, error, note, sentUntil } = state;
  const progress = countProgress(locale, head);
  const more = countsNeeded(locale, head);
  const busy = stage !== null;
  const counted = head !== null && !head.due;
  const leadLine = useRef<HTMLParagraphElement>(null);
  const countButton = useRef<HTMLButtonElement>(null);
  const waitLine = useRef<HTMLParagraphElement>(null);
  const keepFocus = useFocusFallback();
  let lead = t(locale, "chainIdentity.waves.settle.disqualifyFirst");
  if (progress !== null) {
    lead = `${lead} ${progress}`;
  }
  if (state.readFailed) {
    lead = t(locale, "chainIdentity.waves.settle.readFailed");
  } else if (counted) {
    lead = t(locale, "chainIdentity.waves.settle.disqualifyNow");
  }
  return (
    <div className="tw-mt-4 tw-space-y-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-p-3">
      <p
        ref={leadLine}
        role={state.readFailed ? "alert" : undefined}
        tabIndex={-1}
        className={`tw-m-0 tw-text-sm tw-text-iron-200 ${FOCUS_TARGET_CLASS}`}
      >
        {lead}
      </p>
      {state.readFailed && (
        <button
          type="button"
          className={`${COMPETITION_BUTTON} aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-50`}
          disabled={busy}
          // While the read again is out, it says so and takes no press.
          // It isn't disabled, so it keeps focus.
          aria-disabled={state.rereading ? true : undefined}
          aria-busy={state.rereading ? true : undefined}
          onClick={state.reread}
          // Once a read again succeeds, this goes: focus moves to the count,
          // or, when none is offered, to the lead line, in the dialog. When
          // it fails, this stays, with focus.
          onFocus={(event) => {
            keepFocus(event.currentTarget, [countButton, leadLine]);
          }}
        >
          {t(
            locale,
            state.rereading
              ? "chainIdentity.waves.settle.retrying"
              : "chainIdentity.retry"
          )}
        </button>
      )}
      {/* In the dialog with "Try again", so a screen reader says the line
          when a read again fails too. Empty, it takes no place in the
          layout. */}
      {state.readFailed && (
        <p
          role="status"
          className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400 empty:tw-absolute"
        >
          {state.readFailedAgain &&
            t(locale, "chainIdentity.waves.settle.readFailedAgain")}
        </p>
      )}
      {!state.readFailed && !counted && (
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "chainIdentity.waves.settle.text")}
        </p>
      )}
      {more !== null && (
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {more}
        </p>
      )}
      {/* Always in the dialog, so a screen reader says the line once it
          appears. Empty, it takes no place in the layout. */}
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
          onClick={() => {
            void state.count(
              head === null ? undefined : { occurrence: head.occurrence }
            );
          }}
          // When this goes while it has focus, as a hold takes it away,
          // focus moves to the wait line, or, with none, to the lead line.
          onFocus={(event) => {
            keepFocus(event.currentTarget, [waitLine, leadLine]);
          }}
        >
          {t(locale, "chainIdentity.waves.settle.action")}
        </button>
      )}
      {stage !== null && (
        <p aria-live="polite" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {stageWords(locale, stage)}
        </p>
      )}
      {state.fee !== null && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">{state.fee}</p>
      )}
      {note !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {note}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="tw-m-0 tw-text-sm tw-text-red">
          {error}
        </p>
      )}
    </div>
  );
}
