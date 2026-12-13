"use client";

import { useId, useState } from "react";

import ChainSignCheck from "@/components/chain-identity/ChainSignCheck";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoBody, DoConfirm } from "@/lib/chain-transactions/do/entry";

import { FeeLines } from "../SendParts";
import { TX_CARD } from "../txUi";

import type { DoPhase } from "./doFlow";

type Reviewed = Extract<
  DoPhase,
  { readonly kind: "review" | "signing" | "sending" }
>;

/**
 * For a change that can't be undone, what the person confirms first: a
 * tick, or the text the entry names, typed exactly.
 */
function ConfirmStep({
  locale,
  confirm,
  text,
  busy,
  onReady,
}: {
  readonly locale: SupportedLocale;
  readonly confirm: DoConfirm;
  readonly text: string | null;
  readonly busy: boolean;
  readonly onReady: (ready: boolean) => void;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  if (confirm.kind === "tick") {
    return (
      <label
        htmlFor={id}
        className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-text-sm tw-leading-6 tw-text-iron-100"
      >
        <input
          id={id}
          type="checkbox"
          className="tw-mt-1 tw-h-4 tw-w-4"
          disabled={busy}
          onChange={(event) => onReady(event.target.checked)}
        />
        {t(locale, confirm.words)}
      </label>
    );
  }
  return (
    <div>
      <label htmlFor={id} className={CHAIN_LABEL_CLASS}>
        {t(locale, confirm.words, { text: text ?? "" })}
      </label>
      <input
        id={id}
        className={CHAIN_INPUT_CLASS}
        value={typed}
        disabled={busy}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${id}-what`}
        onChange={(event) => {
          setTyped(event.target.value);
          onReady(text !== null && event.target.value === text);
        }}
      />
      <p id={`${id}-what`} className={CHAIN_HINT_CLASS}>
        {t(locale, "transactions.doScreen.confirmType", { text: text ?? "" })}
      </p>
    </div>
  );
}

/**
 * The step before the wallet opens: what the change's record will say and
 * each value the wallet asks to sign, read from the checked copy the wallet
 * is given (ChainSignCheck); the fee it signs at most; for a change that
 * can't be undone, the entry's confirm step; then Sign, or Back to the form.
 */
export function DoReview({
  locale,
  phase,
  confirm,
  body,
  reads,
  onSign,
  onBack,
}: {
  readonly locale: SupportedLocale;
  readonly phase: Reviewed;
  readonly confirm: DoConfirm | undefined;
  readonly body: DoBody;
  readonly reads: unknown;
  readonly onSign: () => void;
  readonly onBack: () => void;
}) {
  const [confirmed, setConfirmed] = useState(confirm === undefined);
  const busy = phase.kind !== "review";
  const text = confirm?.kind === "type" ? confirm.text(body, reads) : null;
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-4`}
      data-do-review=""
    >
      <ChainSignCheck draft={phase.checked.draft} keyType={1} />
      <div>
        <p className={CHAIN_LABEL_CLASS}>
          {t(locale, "transactions.send.fee.label")}
        </p>
        <FeeLines
          locale={locale}
          shown={phase.shown}
          own="transactions.doScreen.fee.own"
        />
      </div>
      {confirm !== undefined && (
        <ConfirmStep
          locale={locale}
          confirm={confirm}
          text={text}
          busy={busy}
          onReady={setConfirmed}
        />
      )}
      <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row-reverse">
        <Button
          variant="primary"
          size="lg"
          type="button"
          disabled={!confirmed || busy}
          loading={busy}
          onClick={onSign}
        >
          {t(
            locale,
            phase.kind === "sending"
              ? "transactions.sending"
              : "transactions.doScreen.sign"
          )}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          type="button"
          disabled={busy}
          onClick={onBack}
        >
          {t(locale, "transactions.doScreen.back")}
        </Button>
      </div>
      {phase.kind === "signing" && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "transactions.signingNote")}
        </p>
      )}
    </section>
  );
}
