"use client";

import { useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import Button from "@/components/utils/button/Button";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  controlKind,
  draftControlCancel,
  isSenior,
} from "@/lib/chain-identity/controlChanges";
import type {
  ChainControlChange,
  ChainIdentity,
  ChainIdentityControl,
  ChainLapsedControlChange,
} from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import ChainActionStatus from "./ChainActionStatus";
import { chainRefusalName } from "./chainErrorMessage";
import { CHAIN_HINT_CLASS, shortHex } from "./chainIdentityUi";
import {
  appliesOnText,
  LAPSED_KEYS,
  lapsedReasonText,
  utcDayText,
  WAITING_KEYS,
  WHAT_KEYS,
} from "./controlWords";
import { useChainAction } from "./useChainAction";

const same = (a: string | null, b: string) =>
  a !== null && a.toLowerCase() === b.toLowerCase();

function waitingText(
  locale: SupportedLocale,
  change: ChainControlChange,
  wallet: Hex
): string {
  const date = appliesOnText(locale, change.dueMs);
  // A removal of this very wallet is the one to catch.
  const what =
    change.kind === "remove" && same(change.wallet, wallet)
      ? t(locale, "chainIdentity.waiting.removeThis", { date })
      : t(locale, WAITING_KEYS[controlKind(change)], {
          wallet: shortHex(change.wallet ?? ""),
          date,
        });
  const by = same(change.proposer, wallet)
    ? t(locale, "chainIdentity.waiting.startedByThis")
    : t(locale, "chainIdentity.waiting.startedBy", {
        wallet: shortHex(change.proposer),
      });
  return `${what} ${by}`;
}

const lapsedText = (
  locale: SupportedLocale,
  change: ChainLapsedControlChange
) =>
  t(locale, LAPSED_KEYS[controlKind(change)], {
    wallet: shortHex(change.wallet ?? ""),
    date: utcDayText(locale, change.lapsedMs),
    reason: lapsedReasonText(locale, change.reasonCode),
  });

/**
 * A cancel the chain refused because the change no longer waits: it
 * applied or lapsed at 00:00 UTC, or another wallet cancelled it first
 * (0x1002 NOT_FOUND). Null for any other outcome.
 */
function goneText(locale: SupportedLocale, error: unknown): string | null {
  if (chainRefusalName(error) !== "NOT_FOUND") {
    return null;
  }
  const reason = t(locale, "chainIdentity.waiting.gone");
  if (isRefusedNotFinal(error)) {
    return reason;
  }
  return error instanceof ChainOperationError && error.reason === "failed"
    ? t(locale, "chainIdentity.action.failedCharged", { reason })
    : t(locale, "chainIdentity.action.failed", { reason });
}

/**
 * The identity's changes that wait under the identity control rule (rule
 * version 11), wherever they were started: joins, removals of another
 * wallet and a first policy, each with the day it applies; and the ones
 * that came due and didn't apply, with their reason. A senior wallet
 * cancels a waiting change with POLICY_CANCEL kind 4, signed by it alone.
 * 6529 Desktop's browser wallet doesn't sign a cancel yet (its table of
 * network operations has no POLICY_CANCEL), so there the list says to use
 * a browser instead.
 */
export default function ChainWaitingChanges({
  wallet,
  config,
  identity,
  control,
  onChanged,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  readonly control: ChainIdentityControl;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const forwarding = useIsDesktopBrowserWallet();
  // The change being cancelled: fixed when its Cancel is clicked.
  const [target, setTarget] = useState<ChainControlChange | null>(null);
  const cancel = useChainAction(() => onChanged(), {
    onMove: onChanged,
    wallet,
  });

  // A cancel stays in view once its change has gone from the list.
  if (
    !control.decides ||
    (control.pending.length === 0 &&
      control.lapsed.length === 0 &&
      cancel.state.kind === "idle")
  ) {
    return null;
  }
  const senior = isSenior(control, wallet);
  const canCancel = senior && !forwarding;
  const gone =
    cancel.state.kind === "failed"
      ? goneText(locale, cancel.state.error)
      : null;

  const startCancel = (change: ChainControlChange) => {
    setTarget(change);
    void cancel.prepare(async () => ({
      draft: await draftControlCancel(
        identity.principalId,
        wallet,
        change.changeId
      ),
      signer: walletSigner(config, wallet),
      payer: "identity",
    }));
  };

  const note =
    target === null
      ? undefined
      : t(locale, "chainIdentity.waiting.cancelNote", {
          change: t(locale, WHAT_KEYS[controlKind(target)], {
            wallet: shortHex(target.wallet ?? ""),
          }),
        });

  let bodyExtra = "";
  if (!senior) {
    bodyExtra = ` ${t(locale, "chainIdentity.waiting.bodyTooNew")}`;
  } else if (forwarding) {
    bodyExtra = ` ${t(locale, "chainIdentity.waiting.bodyDesktop")}`;
  }

  return (
    <div className="tw-mt-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4">
      {control.pending.length > 0 && (
        <>
          <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "chainIdentity.waiting.heading")}
          </h3>
          <p className="tw-mb-3 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "chainIdentity.waiting.body")}
            {bodyExtra}
          </p>
          <ul className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
            {control.pending.map((change) => {
              const textId = `chain-identity-waiting-${change.changeId}`;
              return (
                <li
                  key={change.changeId}
                  className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-px-3 tw-py-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
                >
                  <span
                    id={textId}
                    className="tw-min-w-0 tw-text-sm tw-text-iron-200"
                  >
                    {waitingText(locale, change, wallet)}
                  </span>
                  {canCancel && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-describedby={textId}
                      disabled={cancel.busy || cancel.state.kind === "confirm"}
                      onClick={() => startCancel(change)}
                    >
                      {t(locale, "chainIdentity.waiting.cancel")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ChainActionStatus
        state={gone === null ? cancel.state : { kind: "idle" }}
        note={note}
        onConfirm={() => void cancel.confirm()}
        onCancel={cancel.cancel}
      />
      {gone !== null && (
        <p role="alert" className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-error">
          {gone}
        </p>
      )}
      {control.lapsed.length > 0 && (
        <div className={control.pending.length > 0 ? "tw-mt-4" : undefined}>
          <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "chainIdentity.waiting.lapsedHeading")}
          </h3>
          <ul className="tw-mb-0 tw-mt-1.5 tw-list-none tw-space-y-1 tw-p-0">
            {control.lapsed.map((change) => (
              <li key={change.changeId} className={CHAIN_HINT_CLASS}>
                {lapsedText(locale, change)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
