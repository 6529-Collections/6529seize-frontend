"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import type { Config } from "wagmi";

import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { CheckedDraft } from "@/lib/chain-transactions/checkedDraft";
import type { AskResult } from "@/lib/chain-transactions/do/doAsk";
import {
  draftChecked,
  quote,
  signAndSubmit,
  type Quote,
} from "@/lib/chain-transactions/flow";
import {
  keepOpRecord,
  markOpReplaced,
  signedOpRecord,
} from "@/lib/chain-transactions/opRecords";
import {
  pickCover,
  readCovers,
  type Cover,
  type OpsFacts,
} from "@/lib/chain-transactions/reads";
import { placeGone } from "@/lib/chain-transactions/status";
import { storeDoc } from "@/lib/chain-waves/docs";

import { signErrorText, unanswered } from "../txErrors";
import { txKey } from "../useTxBase";

/**
 * What a /transactions/do screen does once its form is filled, as Send
 * does it (sendFlow.ts): a probe draft for the fee it shows; at Continue
 * the documents the body names go to the store, and the change is drafted
 * again and checked whole (flow.ts draftChecked); the person checks what
 * the wallet will sign; the wallet signs the checked copy; the record is
 * kept, and the screen hands over to it.
 */

export type DoPhase =
  | { readonly kind: "form" }
  | { readonly kind: "checking" }
  | {
      readonly kind: "review" | "signing" | "sending";
      readonly checked: CheckedDraft;
      readonly shown: Quote;
    }
  | { readonly kind: "error"; readonly text: string };

export const DO_FORM: DoPhase = { kind: "form" };

/** Why a change didn't go out, in one sentence, in its record's words. */
export function doErrorText(
  locale: SupportedLocale,
  error: unknown,
  op: string
): string {
  if (
    error instanceof ChainOperationError &&
    error.resultName === "DRAFT_REFUSED"
  ) {
    // Refused before any draft was asked for: nothing reached the chain.
    return t(locale, "transactions.doScreen.cantAsk");
  }
  return signErrorText(locale, error, { op });
}

/** The ask, or a throw that the probe and the check report as words. */
const askOf = (result: AskResult) => {
  if ("refused" in result) {
    throw new ChainOperationError(
      "draft_mismatch",
      "This page can't ask for this change.",
      "DRAFT_REFUSED"
    );
  }
  return result.ask;
};

/** The operation's code as a sponsorship lists it ("0x0901"). */
const codeOf = (opType: number): string =>
  `0x${opType.toString(16).padStart(4, "0")}`;

/**
 * The fee, from a probe draft of the change once the form is complete
 * (`key` names it; null until then): sponsored where an allowance for the
 * wallet covers this operation and the draft says it pays.
 */
export function useDoQuote(input: {
  readonly key: string | null;
  readonly makeAsk: (cover: Cover | null) => AskResult;
  readonly wallet: Hex | null;
  readonly opType: number;
  readonly sponsorable: boolean;
  readonly now: number;
}) {
  const { wallet, sponsorable } = input;
  const covers = useQuery({
    queryKey: txKey("covers", wallet),
    queryFn: ({ signal }) => readCovers(wallet as Hex, signal),
    enabled: wallet !== null && sponsorable,
    staleTime: 30_000,
  });
  const cover = sponsorable
    ? pickCover(covers.data ?? null, codeOf(input.opType), input.now)
    : null;
  const settled = useDebouncedValue(input.key, 400);
  const { makeAsk } = input;
  return useQuery({
    queryKey: txKey("do-quote", settled, cover?.allowanceId ?? null),
    queryFn: ({ signal }) =>
      quote((c) => askOf(makeAsk(c)), cover, signal),
    enabled:
      settled !== null &&
      settled === input.key &&
      !(sponsorable && covers.isPending),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });
}

/**
 * At Continue: the documents to the store, then the change drafted again
 * and checked whole against what the page asked and the fee it showed.
 */
export async function checkDo(input: {
  readonly ask: AskResult;
  readonly shown: Quote;
  readonly facts: OpsFacts;
  readonly networkId: Hex | null;
  readonly docs: readonly Uint8Array[];
}): Promise<CheckedDraft> {
  const ask = askOf(input.ask);
  for (const doc of input.docs) {
    await storeDoc(doc);
  }
  return draftChecked(ask, {
    networkId: input.networkId,
    ruleVersion: input.facts.ruleVersion,
    maxValidityMs: input.facts.maxValidityMs,
    mostFee: input.shown.most,
    mostWork: input.shown.maxWork,
    clock: Date.now(),
    schemas: input.facts.schemas,
  });
}

/**
 * The wallet signs the checked copy; the record is kept before the
 * submit, so a page closed while it sends still finds the transaction;
 * then the screen goes to the record. A place in line another change took
 * marks the record replaced; a submit the gateway may still have taken
 * goes to the record too, which reads what the chain says.
 */
export async function signDo(input: {
  readonly config: Config;
  readonly locale: SupportedLocale;
  readonly connected: Hex;
  readonly checked: CheckedDraft;
  readonly shown: Quote;
  /** The operation's name, as GET /v1/ops lists it. */
  readonly op: string;
  readonly setPhase: (phase: DoPhase) => void;
  readonly go: (href: string) => void;
}): Promise<void> {
  const { checked, shown, setPhase, go } = input;
  const href = `/transactions/${checked.txId}`;
  setPhase({ kind: "signing", checked, shown });
  try {
    await signAndSubmit(input.config, input.connected, checked, () => {
      setPhase({ kind: "sending", checked, shown });
      const record = signedOpRecord(
        { ...checked.draft, opName: input.op },
        { signedAt: Date.now(), sponsor: shown.cover?.sponsor ?? null }
      );
      if (record !== null) {
        keepOpRecord(record);
      }
    });
    go(href);
  } catch (error) {
    if (placeGone(error)) {
      markOpReplaced(checked.txId);
      go(href);
      return;
    }
    if (unanswered(error)) {
      go(href);
      return;
    }
    setPhase({
      kind: "error",
      text: doErrorText(input.locale, error, input.op),
    });
  }
}
