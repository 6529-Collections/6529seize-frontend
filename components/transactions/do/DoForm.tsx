"use client";

import { useRouter } from "next/navigation";
import type { Hex } from "viem";
import { useConfig } from "wagmi";

import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type {
  DoBody,
  DoContext,
  DoEntry,
} from "@/lib/chain-transactions/do/entry";
import { pickKey } from "@/lib/chain-transactions/do/picks";
import type { DraftAsk } from "@/lib/chain-transactions/draftAsk";
import type { Cover, OpsFacts } from "@/lib/chain-transactions/reads";
import type { Say } from "@/lib/chain-transactions/send";

import { SayLine, TX_CARD, TxConnectLine } from "../txUi";

import { checkDo, DO_FORM, doErrorText, signDo } from "./doFlow";
import { whyNot } from "./doFormParts";
import {
  DoFee,
  DoFields,
  DoFormChoice,
  DoNotes,
  DoWhoSigns,
} from "./DoFormSections";
import { DoReview } from "./DoReview";
import { useDoForm } from "./useDoForm";

/**
 * The form of a /transactions/do screen, once the entry's reads are in:
 * the choice of form where the entry has several, the fields as the
 * person fills them (fieldValues.ts reads the body from them), the
 * entry's notes and its guard in its own words, who else signs, the fee
 * from a probe draft, then Continue to the check before signing
 * (DoReview).
 */
export function DoForm({
  locale,
  entry,
  reads,
  ctx,
  values,
  facts,
  networkId,
  connected,
}: {
  readonly locale: SupportedLocale;
  readonly entry: DoEntry;
  readonly reads: unknown;
  readonly ctx: DoContext;
  /** The values the form starts with (linkParams.ts entryStart). */
  readonly values: DoBody;
  readonly facts: OpsFacts;
  readonly networkId: Hex | null;
  readonly connected: Hex | null;
}) {
  const router = useRouter();
  const config = useConfig();
  const state = useDoForm({ entry, reads, ctx, values, facts, connected });
  const { codec, current, form, phase, setPhase, reading, own } = state;
  const shown = state.fee.data ?? null;
  // The entry lets the change go out only while its guard says nothing and
  // its check is clear, as reads that refresh may change either one while
  // the review is shown.
  const clear = state.guard === null && state.check.kind === "clear";
  // The review stands only for the change asked for at Continue, whole:
  // its form, its body (fixed fields and pick sets included), who it acts
  // for, who signs and its nonce lane. A read that refreshes can change it
  // while the review is shown, or while the check that puts it up still
  // runs: the screen then goes back to the form and says so, and Continue
  // checks the change again. It goes back as it renders, so a review of a
  // change that is out of date is never on screen to sign.
  const gateOf = (ask: DraftAsk) => pickKey(ask);
  const standsNow = (cover: Cover | null, gate: string) => {
    const now = state.makeAsk(cover);
    return "ask" in now && gateOf(now.ask) === gate;
  };
  if (
    phase.kind === "review" &&
    !standsNow(phase.shown.cover, phase.facts.gate)
  ) {
    state.setSignerPicks({});
    setPhase({
      kind: "error",
      text: t(locale, "transactions.doScreen.changed"),
    });
  }
  // A check that fails failed for the change it checked. Where a read that
  // refreshed while it ran has changed that change, its words give way to
  // the same note. The form looks once, on the render where the failure
  // lands, and then drops the change it kept, so a wallet picked to sign
  // after that leaves the words as they are.
  if (phase.kind === "error" && phase.asked !== undefined) {
    const { cover, gate } = phase.asked;
    if (standsNow(cover, gate)) {
      setPhase({ kind: "error", text: phase.text });
    } else {
      state.setSignerPicks({});
      setPhase({
        kind: "error",
        text: t(locale, "transactions.doScreen.changed"),
      });
    }
  }

  const onContinue = async () => {
    if (
      own === null ||
      !("ask" in own) ||
      shown === null ||
      connected === null
    ) {
      return;
    }
    // The draft is asked for the wallet connected now, which signs it.
    const wallet = connected;
    // The change goes out as the fee line says: with the sponsorship the
    // probe found paying, else on the wallet's own fee.
    const asked = state.makeAsk(shown.cover);
    if (!("ask" in asked)) {
      return;
    }
    // The entry's look at Sign reads the body asked for, as it is signed:
    // with what the item picked sets, which the form never shows.
    const body = asked.ask.body;
    const gate = gateOf(asked.ask);
    setPhase({ kind: "checking" });
    try {
      const { checked, context } = await checkDo({
        ask: asked,
        shown,
        facts,
        networkId,
        docs: reading.docs,
      });
      setPhase({
        kind: "review",
        checked,
        shown,
        facts: { body, context, wallet, gate },
      });
    } catch (error) {
      setPhase({
        kind: "error",
        text: doErrorText(locale, error, codec.name),
        asked: { cover: shown.cover, gate },
      });
    }
  };
  const reviewed =
    phase.kind === "review" ||
    phase.kind === "signing" ||
    phase.kind === "sending"
      ? phase
      : null;
  const why: Say | null = state.othersToo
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
        <DoFormChoice locale={locale} entry={entry} state={state} />
        <DoFields
          locale={locale}
          rowId={entry.row}
          facts={facts}
          state={state}
        />
        <DoNotes locale={locale} state={state} />
        <DoWhoSigns locale={locale} reads={reads} ctx={ctx} state={state} />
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
          confirm={current.confirm}
          // What the person confirms reads the body asked for, a fixed
          // field and what the item picked sets included.
          body={reviewed.facts.body}
          reads={reads}
          blocked={!clear}
          onBack={() => setPhase(DO_FORM)}
          onSign={() => {
            if (!clear) {
              return;
            }
            void signDo({
              config,
              locale,
              reviewed,
              entry: current,
              reads,
              ctx,
              found: state.found.found,
              op: codec.name,
              setPhase,
              go: (href) => router.push(href),
            });
          }}
        />
      )}
    </div>
  );
}
