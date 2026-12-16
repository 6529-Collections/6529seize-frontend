"use client";

import { useId, useMemo, type ReactNode } from "react";
import type { Hex } from "viem";

import { CHAIN_LABEL_CLASS } from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoContext, DoEntry } from "@/lib/chain-transactions/do/entry";
import type { OpsFacts } from "@/lib/chain-transactions/reads";

import { FeeLines } from "../SendParts";
import { SayLine, TX_LINK } from "../txUi";

import { DoFieldInput, type FieldEnv } from "./DoFieldInput";
import { doErrorText, type DoPhase } from "./doFlow";
import { opChoices, pathOf } from "./doFormParts";
import { DoSigners } from "./DoSigners";
import { sayLine, sayText } from "./doWords";
import type { DoCheck } from "./useDoCheck";
import type { useDoForm } from "./useDoForm";

/** What the form's sections read: the form's state (useDoForm). */
type DoState = ReturnType<typeof useDoForm>;

/**
 * Whether the form takes no input: the change is being checked, is shown
 * for review, or is being signed or sent.
 */
const busyIn = (state: DoState): boolean =>
  state.phase.kind !== "form" && state.phase.kind !== "error";

/**
 * The step once the person picks who signs after a failed check: the
 * failure's words stay, without the change it checked, so the form stops
 * comparing the two (DoForm.tsx), which would take the pick back. Any
 * other step stays as it is.
 */
const dropAsked = (phase: DoPhase): DoPhase =>
  phase.kind === "error" && phase.asked !== undefined
    ? { kind: "error", text: phase.text }
    : phase;

/**
 * The choice of form, where an entry has several and the person chooses
 * (entry.ts `forms`); nothing where the chain decides it (`formOf`).
 */
export function DoFormChoice({
  locale,
  entry,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly entry: DoEntry;
  readonly state: DoState;
}) {
  const name = useId();
  const forms = entry.forms ?? [];
  if (forms.length === 0 || entry.formOf !== undefined) {
    return null;
  }
  return (
    <fieldset
      className="tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-border-0 tw-p-0"
      data-forms=""
    >
      <legend className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.doScreen.choose")}
      </legend>
      {forms.map((form) => (
        <label
          key={form.op}
          className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-100 has-[:checked]:tw-border-primary-400/60"
        >
          <input
            type="radio"
            name={name}
            className="tw-mt-1 tw-h-4 tw-w-4"
            checked={state.chosen === form.op}
            disabled={busyIn(state)}
            onChange={() => state.chooseForm(form.op)}
          />
          <span>{sayText(locale, form.say)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The form's fields, each as its kind takes it. */
export function DoFields({
  locale,
  rowId,
  facts,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly rowId: string;
  readonly facts: OpsFacts;
  readonly state: DoState;
}) {
  const ops = useMemo(() => opChoices(locale, facts), [locale, facts]);
  const { form, typed, setTyped, edit, reading, offers } = state;
  const env: FieldEnv = {
    locale,
    busy: busyIn(state),
    slug: state.current.slug,
    rowId,
    problems: reading.problems,
    waiting: new Set(reading.waiting),
    hidden: new Set(reading.hidden),
    picks: (at) => offers.items.get(pathOf(at)) ?? [],
    pickNotes: (at) => offers.notes.get(pathOf(at)) ?? [],
    ops,
    lookup: state.lookup,
  };
  return (
    <>
      {form.fields.map((field) => (
        <DoFieldInput
          key={field.name}
          field={field}
          at={field.name}
          top
          typed={typed[field.name] ?? null}
          onChange={(next) =>
            edit(() => setTyped((prev) => ({ ...prev, [field.name]: next })))
          }
          env={env}
        />
      ))}
    </>
  );
}

/** Who else signs, from the body once it is filled in. */
export function DoWhoSigns({
  locale,
  reads,
  ctx,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly state: DoState;
}) {
  const { current, complete, seen, signerPicks, setSignerPicks } = state;
  return (
    <DoSigners
      locale={locale}
      roles={(current.signers ?? []).map((signer) => ({
        signer,
        wallets: complete
          ? signer
              .wallets(seen, reads)
              .map((w) => w.toLowerCase() as Hex)
              .filter((w) => w !== ctx.wallet)
          : [],
      }))}
      entryZero={ctx.wallet}
      body={seen}
      reads={reads}
      picks={signerPicks}
      busy={busyIn(state)}
      onPicks={(role, wallets) => {
        state.setPhase(dropAsked);
        setSignerPicks((prev) => ({ ...prev, [role]: wallets }));
      }}
    />
  );
}

/** The fee line: the probe's fee, why there is none, or that it is read. */
export function DoFee({
  locale,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly state: DoState;
}) {
  const { fee, shownAsk, codec } = state;
  const shown = fee.data ?? null;
  return (
    <div>
      <p className={CHAIN_LABEL_CLASS}>
        {t(locale, "transactions.send.fee.label")}
      </p>
      {shown !== null && (
        <FeeLines
          locale={locale}
          shown={shown}
          own="transactions.doScreen.fee.own"
        />
      )}
      {shown === null && fee.isError && (
        <p
          role="alert"
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-rose-300"
          data-fee-refused=""
        >
          {doErrorText(locale, fee.error, codec.name)}
        </p>
      )}
      {shown === null && !fee.isError && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400" data-fee-none="">
          {t(
            locale,
            shownAsk === null
              ? "transactions.doScreen.fee.after"
              : "transactions.send.fee.reading"
          )}
        </p>
      )}
    </div>
  );
}

/**
 * The entry's notes on what is filled in so far, its guard's words, and a
 * read of the item picked that failed, with a way to read it again.
 */
export function DoNotes({
  locale,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly state: DoState;
}) {
  const { notes, found, guard } = state;
  return (
    <>
      {notes.map((note, index) => (
        <SayLine
          key={`${note.words}-${index}`}
          locale={locale}
          say={sayLine(locale, note, "dim")}
        />
      ))}
      {found.failed && (
        <TryAgain locale={locale} data="found-failed" onRetry={found.retry}>
          <SayLine
            locale={locale}
            say={{ tone: "bad", key: "transactions.doScreen.readFailed" }}
          />
        </TryAgain>
      )}
      {guard !== null && (
        <SayLine locale={locale} say={sayLine(locale, guard, "bad")} />
      )}
      <DoCheckLine locale={locale} check={state.check} />
    </>
  );
}

/** Words that say a read failed, with a way to run it again. */
function TryAgain({
  locale,
  data,
  onRetry,
  children,
}: {
  readonly locale: SupportedLocale;
  readonly data: string;
  readonly onRetry: () => void;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-1" {...{ [`data-${data}`]: "" }}>
      {children}
      <button
        type="button"
        className={`${TX_LINK} tw-self-start tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
        onClick={onRetry}
      >
        {t(locale, "transactions.doScreen.readAgain")}
      </button>
    </div>
  );
}

/**
 * Where the entry's check of the body shown stands (useDoCheck.ts): its
 * words when it refuses, why it couldn't check, with a way to try again,
 * or that it is checking. Nothing while it waits for the form, or once it
 * is clear.
 */
function DoCheckLine({
  locale,
  check,
}: {
  readonly locale: SupportedLocale;
  readonly check: DoCheck;
}) {
  switch (check.kind) {
    case "checking":
      return (
        <div data-check="checking">
          <SayLine
            locale={locale}
            say={{ tone: "dim", key: "transactions.doScreen.checking" }}
          />
        </div>
      );
    case "refused":
      return (
        <div data-check="refused">
          <SayLine locale={locale} say={sayLine(locale, check.say, "bad")} />
        </div>
      );
    case "unchecked":
      return (
        <TryAgain locale={locale} data="check-unchecked" onRetry={check.retry}>
          <SayLine locale={locale} say={sayLine(locale, check.say, "bad")} />
        </TryAgain>
      );
    case "waiting":
    case "clear":
      return null;
  }
}
