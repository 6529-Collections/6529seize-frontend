"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { confirmFeeLine } from "@/lib/chain-identity/feePayer";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { formatFake6529 } from "./chainAmount";
import { chainFailureText, isFeeShortfall } from "./chainErrorMessage";
import { shortHex } from "./chainIdentityUi";
import ChainSignCheck from "./ChainSignCheck";
import { useChainRuleVersion } from "./chainRuleVersion";
import type { ChainActionState } from "./useChainAction";

const CONFIRM_FEE_COPY = {
  identity: "chainIdentity.action.confirmIdentity",
  wallet: "chainIdentity.action.confirmWallet",
  otherWallet: "chainIdentity.action.confirmOtherWallet",
  unnamed: "chainIdentity.action.confirmFee",
} as const;

/**
 * Where "$fake6529 for fees" is, for a change its fee stopped: the same
 * page's section, or the tab that holds it on the identity page.
 */
export const ChainFeesHrefContext = createContext("#chain-identity-fees");

/**
 * Where a change stands: the fee to confirm, the wallet prompt, the wait for
 * the 6529 Network, and the outcome.
 */
export default function ChainActionStatus({
  state,
  onConfirm,
  onCancel,
  note,
  feeText,
}: {
  readonly state: ChainActionState;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /**
   * What the change does that the person should know before signing; a
   * list is shown as short paragraphs, in order.
   */
  readonly note?: string | readonly string[] | undefined;
  /**
   * The fee line when an identity other than this wallet's pays it; used
   * only while that identity is the payer.
   */
  readonly feeText?: ((amount: string) => string) | undefined;
}) {
  // One live region, present from the first render, so each step is read
  // out. The check before signing sits outside it, on the confirm step only,
  // so its lines are read when the person reaches them, not at every step.
  return (
    <>
      {state.kind === "confirm" && (
        <ChainSignCheck draft={state.draft} keyType={state.keyType} />
      )}
      <div aria-live="polite" aria-atomic="true">
        <ChainActionStatusContent
          state={state}
          onConfirm={onConfirm}
          onCancel={onCancel}
          note={note}
          feeText={feeText}
        />
      </div>
    </>
  );
}

function ChainActionStatusContent({
  state,
  onConfirm,
  onCancel,
  note,
  feeText,
}: {
  readonly state: ChainActionState;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly note?: string | readonly string[] | undefined;
  readonly feeText?: ((amount: string) => string) | undefined;
}) {
  const locale = useBrowserLocale();
  const ruleVersion = useChainRuleVersion();
  const feesHref = useContext(ChainFeesHrefContext);

  if (state.kind === "idle") {
    return null;
  }

  if (state.kind === "confirm") {
    const amount = formatFake6529(locale, state.maxFee, true);
    const line = confirmFeeLine({
      payer: state.payer,
      draftPayer: state.draftPayer,
      keyType: state.keyType,
      ruleVersion,
    });
    const fee =
      (line === "identity" ? feeText?.(amount) : undefined) ??
      t(locale, CONFIRM_FEE_COPY[line], {
        amount,
        wallet: shortHex(state.draftPayer?.account ?? ""),
      });
    return (
      <div className="tw-mt-3 tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-p-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <div className="tw-min-w-0 tw-space-y-1">
          {(typeof note === "string" ? [note] : (note ?? []))
            .filter((part) => part !== "")
            .map((part) => (
              <p
                key={part}
                className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100"
              >
                {part}
              </p>
            ))}
          <p className="tw-m-0 tw-text-sm tw-text-iron-200">{fee}</p>
        </div>
        <div className="tw-flex tw-shrink-0 tw-gap-2">
          <Button variant="primary" size="sm" onClick={onConfirm}>
            {t(
              locale,
              state.keyType === 1
                ? "chainIdentity.action.sign"
                : "chainIdentity.action.confirmKey"
            )}
          </Button>
          <Button variant="secondary" size="sm" onClick={onCancel}>
            {t(locale, "chainIdentity.action.cancel")}
          </Button>
        </div>
      </div>
    );
  }

  if (state.kind === "failed") {
    const short = isFeeShortfall(state.error);
    return (
      <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-error">
        {chainFailureText(locale, state.error)}
        {short && (
          <>
            {" "}
            <Link
              href={feesHref}
              className="hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300"
            >
              {t(locale, "chainIdentity.action.feeHint")}
            </Link>
          </>
        )}
      </p>
    );
  }

  return (
    <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
      {progressText(locale, state)}
    </p>
  );
}

const PROGRESS_COPY = {
  preparing: "chainIdentity.action.preparing",
  signingDocument: "chainIdentity.action.signingDocument",
  signing: "chainIdentity.action.signing",
  sending: "chainIdentity.action.sending",
  held: "chainIdentity.action.held",
} as const;

/**
 * The line for a change on its way or done. Done once a block holds it,
 * with the note that it is final in a few minutes until its block is.
 */
function progressText(
  locale: SupportedLocale,
  state: Exclude<ChainActionState, { kind: "idle" | "confirm" | "failed" }>
): string {
  const words = inBlockWords(locale);
  switch (state.kind) {
    case "done":
      return state.final
        ? t(locale, "chainIdentity.action.done")
        : words.stageDone;
    case "unkept":
      return state.lapsed
        ? t(locale, "chainIdentity.action.notKeptLapsed")
        : words.stageWaiting;
    case "unfollowed":
      return t(locale, "chainIdentity.action.unfollowed");
    case "preparing":
    case "signingDocument":
    case "signing":
    case "sending":
    case "held":
      return t(locale, PROGRESS_COPY[state.kind]);
  }
}
