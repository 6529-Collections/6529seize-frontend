"use client";

import Link from "next/link";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { confirmFeeLine } from "@/lib/chain-identity/feePayer";
import { formatFake6529 } from "./chainAmount";
import { chainFailureText, isFeeShortfall } from "./chainErrorMessage";
import { ChainBusyText, shortHex } from "./chainIdentityUi";
import { useChainRuleVersion } from "./chainRuleVersion";
import type { ChainActionState } from "./useChainAction";

/** The steps that are still under way: they show a spinner. */
const UNDER_WAY: ReadonlySet<ChainActionState["kind"]> = new Set([
  "preparing",
  "signingDocument",
  "signing",
  "sending",
]);

const CONFIRM_FEE_COPY = {
  identity: "chainIdentity.action.confirmIdentity",
  wallet: "chainIdentity.action.confirmWallet",
  otherWallet: "chainIdentity.action.confirmOtherWallet",
  unnamed: "chainIdentity.action.confirmFee",
} as const;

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
  /** What the change does that the person should know before signing. */
  readonly note?: string | undefined;
  /**
   * The fee line when an identity other than this wallet's pays it; used
   * only while that identity is the payer.
   */
  readonly feeText?: ((amount: string) => string) | undefined;
}) {
  // One live region, present from the first render, so each step is read out.
  return (
    <div aria-live="polite" aria-atomic="true">
      <ChainActionStatusContent
        state={state}
        onConfirm={onConfirm}
        onCancel={onCancel}
        note={note}
        feeText={feeText}
      />
    </div>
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
  readonly note?: string | undefined;
  readonly feeText?: ((amount: string) => string) | undefined;
}) {
  const locale = useBrowserLocale();
  const ruleVersion = useChainRuleVersion();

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
          {note && (
            <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100">
              {note}
            </p>
          )}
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
              href="#chain-identity-fees"
              className="hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300"
            >
              {t(locale, "chainIdentity.action.feeHint")}
            </Link>
          </>
        )}
      </p>
    );
  }

  const key = {
    preparing: "chainIdentity.action.preparing",
    signingDocument: "chainIdentity.action.signingDocument",
    signing: "chainIdentity.action.signing",
    sending: "chainIdentity.action.sending",
    held: "chainIdentity.action.held",
    done: "chainIdentity.action.done",
  } as const;
  const text = t(locale, key[state.kind]);
  return (
    <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-300">
      {UNDER_WAY.has(state.kind) ? <ChainBusyText text={text} /> : text}
    </p>
  );
}
