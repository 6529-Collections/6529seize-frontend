"use client";

import "@/i18n/namespaces/chain-identity";
import {
  countProgress,
  countSentLine,
  countsNeeded,
} from "@/components/competitions/ChainResultCount";
import { stageWords } from "@/components/competitions/chainDecisionSteps";
import { COMPETITION_BUTTON } from "@/components/competitions/CompetitionState";
import type { ChainResultCountState } from "@/components/competitions/useChainResultCount";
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
        role={state.readFailed ? "alert" : undefined}
        className="tw-m-0 tw-text-sm tw-text-iron-200"
      >
        {lead}
      </p>
      {state.readFailed && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy}
          onClick={state.reread}
        >
          {t(locale, "chainIdentity.retry")}
        </button>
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
      {sentUntil !== null && (
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {countSentLine(locale, sentUntil)}
        </p>
      )}
      {state.canCount && (
        <button
          type="button"
          className={COMPETITION_BUTTON}
          disabled={busy}
          onClick={() => {
            void state.count(
              head === null ? undefined : { occurrence: head.occurrence }
            );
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
