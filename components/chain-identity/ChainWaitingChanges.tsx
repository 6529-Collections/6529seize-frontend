"use client";

import { useEffect, useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import Button from "@/components/utils/button/Button";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { draftExpiresAt } from "@/lib/chain-identity/chainTx";
import {
  appliesFromMs,
  cancelEndsMs,
  controlKind,
  draftControlCancel,
  findChange,
  isSenior,
} from "@/lib/chain-identity/controlChanges";
import {
  chainGateway,
  type ChainControlChange,
  type ChainIdentity,
  type ChainIdentityControl,
  type ChainLapsedControlChange,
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
import { useChainClock } from "./useChainClock";
import { useChainSigner } from "./useChainSigner";

const same = (a: string | null, b: string) =>
  a !== null && a.toLowerCase() === b.toLowerCase();

/** How often the list is read again while a listed change is past due. */
const DUE_POLL_MS = 15_000;
/** How many of those reads at most: 10 minutes. */
const DUE_POLLS = 40;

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

/** A fresh read before drafting no longer lists the change as waiting. */
class ChangeGoneError extends Error {
  constructor() {
    super("the change no longer waits");
    this.name = "ChangeGoneError";
  }
}

/**
 * Too late to cancel `change` at `nowMs`: it's due at 00:00 UTC, or from
 * then it was due. Either holds whether it applies or lapses.
 */
const tooLateKey = (change: ChainControlChange, nowMs: number) =>
  appliesFromMs(change.dueMs) <= nowMs
    ? "chainIdentity.waiting.tooLateAfter"
    : "chainIdentity.waiting.tooLate";

/** The change still waits, but its cancel's end has passed. */
class CancelTooLateError extends Error {
  constructor(readonly key: ReturnType<typeof tooLateKey>) {
    super("the cancel's end has passed");
    this.name = "CancelTooLateError";
  }
}

/** The cancel of `change` can still be drafted at `nowMs`: before its end. */
const cancelOpen = (change: ChainControlChange, nowMs: number): boolean =>
  cancelEndsMs(change.dueMs) > nowMs;

/**
 * The end of the cancel of `still`, the change as a fresh read lists it,
 * while it can be drafted at `nowMs`; otherwise why it can't.
 */
function cancelEnd(
  still: ChainControlChange | null,
  nowMs: number
): number | Error {
  if (still === null) {
    return new ChangeGoneError();
  }
  return cancelOpen(still, nowMs)
    ? cancelEndsMs(still.dueMs)
    : new CancelTooLateError(tooLateKey(still, nowMs));
}

/**
 * A cancel at its sign step (`signStep`, null when none is) against the
 * page's read and clock: dropped now once its change leaves the list, its
 * end passes (`lateKey`, the change still listed) or, before its end, its
 * draft's signed expiry passes (`expired`, given as the step's
 * `draftExpired`); and dropped still once that was so (`held`).
 */
function cancelDrop(
  control: ChainIdentityControl,
  target: ChainControlChange | null,
  nowMs: number,
  signStep: { readonly draftExpired: boolean } | null,
  held: boolean
): {
  readonly now: boolean;
  readonly dropped: boolean;
  readonly lateKey: ReturnType<typeof tooLateKey> | null;
  readonly expired: boolean;
} {
  if (target === null || signStep === null) {
    return { now: false, dropped: false, lateKey: null, expired: false };
  }
  const listed = control.decides
    ? findChange(control.pending, target.changeId)
    : null;
  const lateKey =
    listed !== null && !cancelOpen(listed, nowMs)
      ? tooLateKey(listed, nowMs)
      : null;
  // Its end first: a draft that expires at its end is too late there.
  const expired = listed !== null && lateKey === null && signStep.draftExpired;
  const now = listed === null || lateKey !== null || expired;
  return { now, dropped: now || held, lateKey, expired };
}

/**
 * A cancel that found its change no longer waiting: the read just before
 * drafting it (nothing was signed or charged), or the chain's refusal (it
 * applied or lapsed at 00:00 UTC, or another wallet cancelled it first:
 * 0x1002 NOT_FOUND); or one too late to draft, the change still waiting.
 * Null for any other outcome.
 */
function goneText(locale: SupportedLocale, error: unknown): string | null {
  if (error instanceof CancelTooLateError) {
    return t(locale, error.key);
  }
  const reason = t(locale, "chainIdentity.waiting.gone");
  if (error instanceof ChangeGoneError) {
    return reason;
  }
  if (chainRefusalName(error) !== "NOT_FOUND") {
    return null;
  }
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
 * A list can be stale, and a cancel of a change that no longer waits is
 * refused in a block with its fee charged: so the control read is read
 * again before each cancel is drafted, and after a cancel fails; a cancel
 * is drafted to expire within the hour and never after one minute before
 * its change applies, and its Cancel goes then (`cancelEndsMs`); one at
 * its sign step loses its Sign for good once its change leaves the list
 * or reaches that time, and once its draft expires, until Cancel drafts
 * it again; and once a listed
 * change comes due, the list is read again every 15 seconds for up to 10
 * minutes, until no listed change is past due. 6529 Desktop's browser
 * wallet doesn't sign a cancel yet (its table of network operations has no
 * POLICY_CANCEL), so there the list says to use a browser instead.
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
  const signer = useChainSigner();
  // The change being cancelled: fixed when its Cancel is clicked.
  const [target, setTarget] = useState<ChainControlChange | null>(null);
  // Its cancel was dropped at the sign step: kept, so a later read that
  // lists the change again doesn't bring its Sign back.
  const [dropHeld, setDropHeld] = useState(false);
  // Its draft's signed expiry: from then the node refuses it EXPIRED. A
  // click on Sign from then, on the clock as it is at the click, drops it
  // too: the page's clock can be a tick behind.
  const [expiresMs, setExpiresMs] = useState<number | null>(null);
  const [lateClick, setLateClick] = useState(false);
  const cancel = useChainAction(() => onChanged(), {
    onMove: onChanged,
    wallet,
  });
  const nowMs = useChainClock();
  // A listed change that came due applies or lapses in the first block from
  // 00:00 UTC; until a read no longer lists it, read again.
  const cameDue = control.pending.some(
    (change) => appliesFromMs(change.dueMs) <= nowMs
  );
  useEffect(() => {
    if (!cameDue) {
      return undefined;
    }
    onChanged();
    let polls = 1;
    const timer = setInterval(() => {
      if (polls >= DUE_POLLS) {
        clearInterval(timer);
        return;
      }
      polls += 1;
      onChanged();
    }, DUE_POLL_MS);
    return () => clearInterval(timer);
  }, [cameDue, onChanged]);

  // The cancel's change no longer waits, its cancel would come too late,
  // or its draft has expired: a cancel at its sign step is dropped, its
  // Sign gone and the reason shown, and another Cancel can start.
  const drop = cancelDrop(
    control,
    target,
    nowMs,
    cancel.state.kind === "confirm" || cancel.state.kind === "idle"
      ? {
          draftExpired: expiresMs !== null && (expiresMs <= nowMs || lateClick),
        }
      : null,
    dropHeld
  );
  if (drop.now && !dropHeld) {
    setDropHeld(true);
  }
  const dropped = drop.dropped;

  // A cancel stays in view once its change has gone from the list.
  if (
    !control.decides ||
    (control.pending.length === 0 &&
      control.lapsed.length === 0 &&
      cancel.state.kind === "idle" &&
      !dropped)
  ) {
    return null;
  }
  const senior = isSenior(control, wallet);
  const canCancel = senior && !forwarding;
  // Still listed, but past its cancel's end: too late, and due at 00:00
  // UTC or, from then, was due. Before its end, past its draft's expiry:
  // cancel again.
  const droppedKey = drop.expired
    ? "chainIdentity.waiting.expired"
    : (drop.lateKey ?? "chainIdentity.waiting.gone");
  let gone: string | null = null;
  if (cancel.state.kind === "failed") {
    gone = goneText(locale, cancel.state.error);
  } else if (dropped) {
    gone = t(locale, droppedKey);
  }

  const startCancel = (change: ChainControlChange) => {
    setTarget(change);
    setDropHeld(false);
    setExpiresMs(null);
    setLateClick(false);
    void cancel.prepare(async () => {
      // Checked first: a refused wallet gets no read and no draft.
      signer(config);
      // Then read again: a change that no longer waits would be refused
      // in a block, and its fee charged.
      const fresh = await chainGateway.getIdentityControl(identity.principalId);
      const still =
        fresh?.decides === true
          ? findChange(fresh.pending, change.changeId)
          : null;
      // On the clock as it is now: the page's can be a tick behind.
      const atMs = Date.now();
      const endMs = cancelEnd(still, atMs);
      if (endMs instanceof Error) {
        onChanged();
        throw endMs;
      }
      // It expires within the hour, and before its change applies: a
      // block from then refuses it EXPIRED, with nothing charged.
      const draft = await draftControlCancel(
        identity.principalId,
        wallet,
        change.changeId,
        { endMs, nowMs: atMs }
      );
      setExpiresMs(draftExpiresAt(draft));
      return {
        draft,
        signer: walletSigner(config, wallet),
        payer: "identity",
      };
    });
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
                  {canCancel && cancelOpen(change, nowMs) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-describedby={textId}
                      disabled={
                        cancel.busy ||
                        (cancel.state.kind === "confirm" && !dropped)
                      }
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
        onConfirm={() => {
          // On the clock as it is now: a draft past its expiry is dropped,
          // and nothing is signed.
          if (expiresMs !== null && expiresMs <= Date.now()) {
            setLateClick(true);
            return;
          }
          // Read the list again once the cancel ends, also when it failed:
          // a change it found gone shouldn't keep its Cancel.
          void cancel.confirm().then(onChanged);
        }}
        onCancel={() => {
          cancel.cancel();
          setTarget(null);
          setDropHeld(false);
          setExpiresMs(null);
          setLateClick(false);
        }}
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
