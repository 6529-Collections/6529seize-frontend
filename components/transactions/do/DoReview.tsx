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
 * tick, or the text the entry names, typed exactly. The review keeps what
 * is ticked or typed, and reads it against the text as it is now.
 */
function ConfirmStep({
  locale,
  confirm,
  text,
  busy,
  ticked,
  typed,
  onTick,
  onType,
}: {
  readonly locale: SupportedLocale;
  readonly confirm: DoConfirm;
  readonly text: string | null;
  readonly busy: boolean;
  readonly ticked: boolean;
  readonly typed: string;
  readonly onTick: (ticked: boolean) => void;
  readonly onType: (typed: string) => void;
}) {
  const id = useId();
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
          checked={ticked}
          disabled={busy}
          onChange={(event) => onTick(event.target.checked)}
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
        onChange={(event) => onType(event.target.value)}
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
 * Sign stays off while the entry stands in the way (`blocked`), and until
 * what is confirmed matches what the entry asks for now.
 */
export function DoReview({
  locale,
  phase,
  confirm,
  body,
  reads,
  blocked,
  onSign,
  onBack,
}: {
  readonly locale: SupportedLocale;
  readonly phase: Reviewed;
  readonly confirm: DoConfirm | undefined;
  readonly body: DoBody;
  readonly reads: unknown;
  readonly blocked: boolean;
  readonly onSign: () => void;
  readonly onBack: () => void;
}) {
  const [ticked, setTicked] = useState(false);
  const [typed, setTyped] = useState("");
  const busy = phase.kind !== "review";
  const text = confirm?.kind === "type" ? confirm.text(body, reads) : null;
  // Worked out at each render, so text that reads refresh to something new
  // must be typed again. An empty text is never met, so Sign stays off.
  let confirmed = true;
  if (confirm?.kind === "tick") {
    confirmed = ticked;
  } else if (confirm?.kind === "type") {
    confirmed = text !== null && text !== "" && typed === text;
  }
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
          ticked={ticked}
          typed={typed}
          onTick={setTicked}
          onType={setTyped}
        />
      )}
      <div className="tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row-reverse">
        <Button
          variant="primary"
          size="lg"
          type="button"
          disabled={!confirmed || busy || blocked}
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
