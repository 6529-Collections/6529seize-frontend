"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Hex } from "viem";
import { useConfig } from "wagmi";

import { CHAIN_LABEL_CLASS } from "@/components/chain-identity/chainIdentityUi";
import { publicEnv } from "@/config/env";
import Button from "@/components/utils/button/Button";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { doAsk, othersSign } from "@/lib/chain-transactions/do/doAsk";
import type { DoContext, DoEntry } from "@/lib/chain-transactions/do/entry";
import {
  bodyOf,
  pickKey,
  sharedKey,
  type Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import type { Form, FormField } from "@/lib/chain-transactions/do/form";
import { typedFrom } from "@/lib/chain-transactions/do/typedOf";
import type { OpsFacts } from "@/lib/chain-transactions/reads";
import type { Say } from "@/lib/chain-transactions/send";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";

import { FeeLines } from "../SendParts";
import { SayLine, TX_CARD, TxConnectLine } from "../txUi";
import { useAccountLookups } from "../useTxBase";

import { DoFieldInput, type FieldEnv } from "./DoFieldInput";
import type { PickItem } from "./DoInputs";
import {
  checkDo,
  DO_FORM,
  doErrorText,
  signDo,
  useDoQuote,
  type DoPhase,
} from "./doFlow";
import { accountTexts, opChoices, pathOf, whyNot } from "./doFormParts";
import { DoReview } from "./DoReview";
import { DoSigners } from "./DoSigners";
import { sayLine } from "./doWords";

/** Every pick field of the form, a struct's or a list item's included. */
function pickFields(fields: readonly FormField[]): FormField[] {
  return fields.flatMap((field) => [
    ...(field.how.kind === "pick" ? [field] : []),
    ...pickFields(field.fields ?? []),
    ...(field.item === undefined ? [] : pickFields([field.item])),
  ]);
}

/**
 * The items each pick field offers, by its path ("grantees[].who"). Two
 * items sharing a key is the entry's mistake: the field refuses (bodyOf),
 * and the console names the pick and the key.
 */
function pickMap(
  slug: string,
  form: Form,
  reads: unknown,
  ctx: DoContext
): ReadonlyMap<string, readonly PickItem[]> {
  const out = new Map<string, readonly PickItem[]>();
  for (const field of pickFields(form.fields)) {
    if (field.how.kind !== "pick") {
      continue;
    }
    const items = field.how.items(reads, ctx);
    const shared = sharedKey(items);
    if (shared !== null && publicEnv.NODE_ENV !== "production") {
      console.error(
        `/transactions/do/${slug}: two items of the pick "${field.path}" share the key ${shared}`
      );
    }
    out.set(field.path, items);
  }
  return out;
}

/**
 * The form of a /transactions/do screen, once the entry's reads are in:
 * the fields as the person fills them (fieldValues.ts reads the body from
 * them), the entry's guard in its own words, who else signs, the fee from
 * a probe draft, then Continue to the check before signing (DoReview).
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
  readonly rowId: string | null;
  readonly form: Form;
  readonly reads: unknown;
  readonly ctx: DoContext;
  readonly facts: OpsFacts;
  readonly networkId: Hex | null;
  readonly connected: Hex | null;
}) {
  const router = useRouter();
  const config = useConfig();
  const now = useMinuteClock();
  const currency = facts.currencyAsset;
  const { codec } = SIGNED_OPS[entry.op];
  const picks = useMemo(
    () => pickMap(entry.slug, form, reads, ctx),
    [entry.slug, form, reads, ctx]
  );
  const back = { currency, picks: (path: string) => picks.get(path) ?? [] };
  const [typed, setTyped] = useState<Readonly<Record<string, Typed>>>(() =>
    typedFrom(form.fields, entry.prefill?.(reads, ctx) ?? {}, back)
  );
  const [phase, setPhase] = useState<DoPhase>(DO_FORM);
  const answers = useAccountLookups(accountTexts(form.fields, typed));
  const lookup = (text: string) => answers.get(text.trim());

  const reading = bodyOf(form.fields, typed, {
    currency,
    lookup,
    picks: (at) => picks.get(pathOf(at)) ?? [],
  });
  const sets = reading.sets;
  const complete =
    reading.problems.size === 0 &&
    reading.waiting.length === 0 &&
    reading.empty.length === 0;
  const guard = complete ? (entry.guard?.(reading.body, reads, ctx) ?? null) : null;
  const signs = connected !== null && connected === ctx.wallet;
  const makeAsk = (cover: Parameters<typeof doAsk>[0]["cover"]) =>
    doAsk({ entry, form, body: reading.body, sets, reads, ctx, cover });
  const own = complete && guard === null && signs ? makeAsk(null) : null;
  // A change another key signs too waits until the page collects every
  // signature: it is shown, signers and all, but no fee is asked for.
  const othersToo = own !== null && "ask" in own && othersSign(own.ask);
  const shownAsk = own !== null && "ask" in own && !othersToo ? own.ask : null;
  const fee = useDoQuote({
    key: shownAsk === null ? null : pickKey(shownAsk),
    makeAsk,
    wallet: connected,
    opType: codec.opType,
    sponsorable: entry.actor === "wallet",
    now,
  });
  const shown = fee.data ?? null;

  const edit = (change: () => void) => {
    change();
    setPhase(DO_FORM);
  };
  // A pick's sets for fields the form shows are typed in, where the person
  // sees them; the rest come from the item picked each time the body is
  // read (bodyOf `sets`).
  const onPick = (field: FormField, item: PickItem) => {
    const given = item.sets ?? {};
    edit(() =>
      setTyped((prev) => ({
        ...prev,
        ...typedFrom(
          form.fields.filter((f) => f.name !== field.name),
          given,
          back,
          { ...reading.body, ...given }
        ),
      }))
    );
  };
  const ops = useMemo(() => opChoices(locale, facts), [locale, facts]);
  const env: FieldEnv = {
    locale,
    busy: phase.kind !== "form" && phase.kind !== "error",
    rowId,
    problems: reading.problems,
    waiting: new Set(reading.waiting),
    picks: (at) => picks.get(pathOf(at)) ?? [],
    ops,
    lookup,
    onPick,
  };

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
    phase.kind === "review" || phase.kind === "signing" || phase.kind === "sending"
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
          <SayLine locale={locale} say={sayLine(guard, "bad")} />
        )}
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
