"use client";

import { WRAP_BUTTON, BLOCK } from "@/components/user/proxy/proxyStyles";
import { useEffect, useRef } from "react";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import { useChainRuleVersion } from "@/components/chain-identity/chainRuleVersion";
import type { ChainActionState } from "@/components/chain-identity/useChainAction";
import Button from "@/components/utils/button/Button";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/proxy-tdh";
import { confirmFeeLine } from "@/lib/chain-identity/feePayer";
import type { PtdhWriteOp } from "@/lib/chain-ptdh/signRules";
import { ptdhFailureText } from "@/lib/chain-ptdh/writeWords";

const CONFIRM_FEE_COPY = {
  identity: "chainIdentity.action.confirmIdentity",
  wallet: "chainIdentity.action.confirmWallet",
  otherWallet: "chainIdentity.action.confirmOtherWallet",
  unnamed: "chainIdentity.action.confirmFee",
} as const;

/**
 * Where a proxy TDH change stands, in plain states: what it does and its
 * fee before the wallet signs, then waiting for the wallet, sent, in a
 * block, final, or refused with the chain's reason in plain words.
 */
export default function ProxyTdhWriteStatus({
  locale,
  op,
  state,
  note,
  inGrant = false,
  onConfirm,
  onCancel,
}: {
  readonly locale: SupportedLocale;
  readonly op: PtdhWriteOp;
  readonly state: ChainActionState;
  readonly note: readonly string[];
  readonly inGrant?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.kind === "confirm") confirmation.current?.focus();
  }, [state.kind]);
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
    return (
      <div
        ref={confirmation}
        tabIndex={-1}
        role="group"
        aria-label={t(locale, "proxyTdh.write.review")}
        className={`${BLOCK} tw-col-span-full focus:tw-outline focus:tw-outline-2 focus:tw-outline-primary-400 ${inGrant ? "!tw-mt-0" : ""}`}
      >
        <div className="tw-space-y-1.5">
          {note.map((part) => (
            <p
              key={part}
              className="tw-m-0 tw-max-w-3xl tw-text-sm tw-leading-5 tw-text-iron-300 [overflow-wrap:anywhere] first:tw-font-medium first:tw-text-iron-100"
            >
              {part}
            </p>
          ))}
          <p className="tw-m-0 !tw-mt-3 tw-text-meta tw-leading-5 tw-text-iron-400">
            {t(locale, CONFIRM_FEE_COPY[line], {
              amount,
              wallet: shortHex(state.draftPayer?.account ?? ""),
            })}
          </p>
        </div>
        <div className="tw-mt-4 tw-flex tw-flex-wrap tw-gap-2">
          <Button
            className={WRAP_BUTTON}
            variant="primary"
            size="sm"
            onClick={onConfirm}
          >
            {t(locale, "chainIdentity.action.sign")}
          </Button>
          <Button
            className={WRAP_BUTTON}
            variant="secondary"
            size="sm"
            onClick={onCancel}
          >
            {t(locale, "chainIdentity.action.cancel")}
          </Button>
        </div>
      </div>
    );
  }
  if (state.kind === "failed") {
    return (
      <p
        role="alert"
        className="tw-col-span-full tw-m-0 tw-mt-3 tw-text-sm tw-leading-5 tw-text-error"
      >
        {ptdhFailureText(locale, state.error)}
      </p>
    );
  }
  return (
    <p className="tw-col-span-full tw-m-0 tw-mt-3 tw-text-sm tw-leading-5 tw-text-iron-300">
      {progressText(locale, op, state)}
    </p>
  );
}

function progressText(
  locale: SupportedLocale,
  op: PtdhWriteOp,
  state: Exclude<ChainActionState, { kind: "idle" | "confirm" | "failed" }>
): string {
  switch (state.kind) {
    case "preparing":
      return t(locale, "proxyTdh.write.preparing");
    case "signingDocument":
    case "signing":
      return t(locale, "proxyTdh.write.wallet");
    case "sending":
    case "held":
      return t(locale, "proxyTdh.write.sent");
    case "done":
      return state.final
        ? t(locale, `proxyTdh.write.final.${op}` as MessageKey)
        : t(locale, "proxyTdh.write.inBlock");
    case "unkept":
      return state.lapsed
        ? t(locale, "chainIdentity.action.notKeptLapsed")
        : t(locale, "proxyTdh.write.waitingBlock");
    case "unfollowed":
      return t(locale, "chainIdentity.action.unfollowed");
  }
}

/** One permanent live region, including when a revoked row disappears. */
export function ProxyTdhProgress({
  locale,
  op,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly op: PtdhWriteOp | undefined;
  readonly state: ChainActionState;
}) {
  let progress = "";
  if (
    op &&
    state.kind !== "idle" &&
    state.kind !== "confirm" &&
    state.kind !== "failed"
  )
    progress = progressText(locale, op, state);
  return (
    <div aria-live="polite" aria-atomic="true" className="tw-sr-only">
      {progress}
    </div>
  );
}
