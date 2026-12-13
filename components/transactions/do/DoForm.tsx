"use client";

import { useRouter } from "next/navigation";
import type { Hex } from "viem";
import { useConfig } from "wagmi";

import { CHAIN_LABEL_CLASS } from "@/components/chain-identity/chainIdentityUi";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoContext, DoEntry } from "@/lib/chain-transactions/do/entry";
import type { Form } from "@/lib/chain-transactions/do/form";
import type { OpsFacts } from "@/lib/chain-transactions/reads";
import type { Say } from "@/lib/chain-transactions/send";

import { FeeLines } from "../SendParts";
import { SayLine, TX_CARD, TX_LINK, TxConnectLine } from "../txUi";

import { DoFieldInput } from "./DoFieldInput";
import { checkDo, DO_FORM, doErrorText, signDo } from "./doFlow";
import { whyNot } from "./doFormParts";
import { DoReview } from "./DoReview";
import { DoSigners } from "./DoSigners";
import { sayLine } from "./doWords";
import { useDoForm } from "./useDoForm";

/** The fee line: the probe's fee, why there is none, or that it is read. */
function DoFee({
  locale,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly state: ReturnType<typeof useDoForm>;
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
 * The entry's notes on what is filled in so far, and a read of the item
 * picked that failed, with a way to read it again.
 */
function DoNotes({
  locale,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly state: ReturnType<typeof useDoForm>;
}) {
  const { notes, found } = state;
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
        <div className="tw-flex tw-flex-col tw-gap-1" data-found-failed="">
          <SayLine
            locale={locale}
            say={{ tone: "bad", key: "transactions.doScreen.readFailed" }}
          />
          <button
            type="button"
            className={`${TX_LINK} tw-self-start tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
            onClick={found.retry}
          >
            {t(locale, "transactions.doScreen.readAgain")}
          </button>
        </div>
      )}
    </>
  );
}

/**
 * The form of a /transactions/do screen, once the entry's reads are in:
 * the fields as the person fills them (fieldValues.ts reads the body from
 * them), the entry's notes and its guard in its own words, who else
 * signs, the fee from a probe draft, then Continue to the check before
 * signing (DoReview).
 */
export function DoForm({
  locale,
  entry,
  rowId,
  form,
  reads,
  ctx,
  facts,
  networkId,
  connected,
}: {
  readonly locale: SupportedLocale;
  readonly entry: DoEntry;
  readonly rowId: string;
  readonly form: Form;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly facts: OpsFacts;
  readonly networkId: Hex | null;
  readonly connected: Hex | null;
}) {
  const router = useRouter();
  const config = useConfig();
  const state = useDoForm({
    locale,
    entry,
    rowId,
    form,
    reads,
    ctx,
    facts,
    connected,
  });
  const { codec, typed, setTyped, edit, phase, setPhase, reading } = state;
  const { complete, guard, own, othersToo, fee, env } = state;
  const shown = fee.data ?? null;

  const onContinue = async () => {
    if (own === null || shown === null) {
      return;
    }
    setPhase({ kind: "checking" });
    try {
      const checked = await checkDo({
        ask: own,
        shown,
        facts,
        networkId,
        docs: reading.docs,
      });
      setPhase({ kind: "review", checked, shown });
    } catch (error) {
      setPhase({ kind: "error", text: doErrorText(locale, error, codec.name) });
    }
  };
  const reviewed =
    phase.kind === "review" ||
    phase.kind === "signing" ||
    phase.kind === "sending"
      ? phase
      : null;
  const why: Say | null = othersToo
    ? { tone: "warn", key: "transactions.doScreen.cantSignYet" }
    : whyNot({ locale, form, reading, own });

  return (
    <div className="tw-flex tw-flex-col tw-gap-4">
      <form
        className={`${TX_CARD} tw-flex tw-flex-col tw-gap-5`}
        onSubmit={(event) => {
          event.preventDefault();
          void onContinue();
        }}
      >
        {form.fields.map((field) => (
          <DoFieldInput
            key={field.name}
            field={field}
            at={field.name}
            typed={typed[field.name] ?? null}
            onChange={(next) =>
              edit(() => setTyped((prev) => ({ ...prev, [field.name]: next })))
            }
            env={env}
          />
        ))}
        <DoNotes locale={locale} state={state} />
        <DoSigners
          locale={locale}
          roles={(entry.signers ?? []).map((signer) => ({
            signer,
            wallets: complete
              ? signer
                  .wallets(reading.body, reads)
                  .map((w) => w.toLowerCase() as Hex)
                  .filter((w) => w !== ctx.wallet)
              : [],
          }))}
        />
        {guard !== null && (
          <SayLine locale={locale} say={sayLine(locale, guard, "bad")} />
        )}
        <DoFee locale={locale} state={state} />
        <TxConnectLine
          locale={locale}
          wallet={ctx.wallet}
          connected={connected}
        />
        {reviewed === null && (
          <Button
            variant="primary"
            size="lg"
            type="submit"
            disabled={own === null || !("ask" in own) || shown === null}
            loading={phase.kind === "checking"}
            fullWidth
          >
            {t(locale, "transactions.doScreen.continue")}
          </Button>
        )}
        {reviewed === null && <SayLine locale={locale} say={why} />}
        {phase.kind === "error" && (
          <p
            role="alert"
            className="tw-m-0 tw-text-sm tw-leading-6 tw-text-rose-300"
            data-error=""
          >
            {phase.text}
          </p>
        )}
      </form>
      {reviewed !== null && connected !== null && (
        <DoReview
          locale={locale}
          phase={reviewed}
          confirm={entry.confirm}
          body={reading.body}
          reads={reads}
          onBack={() => setPhase(DO_FORM)}
          onSign={() =>
            void signDo({
              config,
              locale,
              connected,
              checked: reviewed.checked,
              shown: reviewed.shown,
              op: codec.name,
              setPhase,
              go: (href) => router.push(href),
            })
          }
        />
      )}
    </div>
  );
}
