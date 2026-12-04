"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import {
  fake6529Input,
  formatFake6529,
} from "@/components/chain-identity/chainAmount";
import { chainRefusalName } from "@/components/chain-identity/chainErrorMessage";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import type { SettleStage } from "@/lib/chain-waves/settle";
import {
  settlePlan,
  type ChainSettlement,
  type SettlePlan,
} from "@/lib/chain-waves/settlement";
import { invalidateCompetitionWave } from "@/services/api/competitions-api";
import { loadSettleFlow } from "./loadSettleFlow";
import {
  ALREADY_CHARGED,
  ALREADY_SETTLED,
  alreadyPaidLine,
  CONNECT_WALLET,
  continueButton,
  costLine,
  DUE_LINE_NO_FEE,
  dueLine,
  FEE_UNKNOWN,
  fitLine,
  lowBalanceLine,
  NOT_LOADED,
  NOT_SIZED,
  PENDING_LINE,
  SETTLE_BUTTON,
  SETTLED,
  WORKING_OUT_FEE,
} from "./settleCopy";

export interface SettleResultPanelProps {
  /** The decision's settlement row, as last read. */
  readonly row: ChainSettlement;
  /** Whether the last read still found it due. */
  readonly due: boolean;
  /** The 6529.io wave, whose results are read again once it settles. */
  readonly waveId: string;
  /** Reads the due results again. */
  readonly onRefresh: () => void;
  /**
   * Under a refusal that already says the result is due: what settling
   * costs and the button, without the due lines.
   */
  readonly compact?: boolean | undefined;
  /** Where a wave shows several due results: which decision this is. */
  readonly label?: string | null | undefined;
}

/** The fee is worked out again at most once a minute. */
const FEE_REFRESH_MS = 60_000;
const DECIMAL = /^\d+$/;

type Stage = "idle" | "loading" | SettleStage;

interface Outcome {
  readonly kind: "already" | "sent";
  readonly occurrence: number;
  /** Whether a block took the request after the count closed, and charged it. */
  readonly charged?: boolean | undefined;
  /** What it was charged, when the node said. */
  readonly feePaid?: string | undefined;
}

/** Someone else's request counted the result first. */
const isAlreadySettled = (error: unknown): boolean => {
  const name = chainRefusalName(error);
  return name === "RESULT_NOT_DUE" || name === "DECISION_NOT_OPEN";
};

/** A value this flow put on its error, when it is a whole number. */
const amountOn = (error: unknown, name: string): string | undefined => {
  const value =
    error instanceof ChainOperationError ? error.values[name] : undefined;
  return value !== undefined && DECIMAL.test(value) ? value : undefined;
};

/** What to say after a settle that didn't go in; null when it was declined. */
function failureNote(locale: SupportedLocale, error: unknown): string | null {
  const needed = amountOn(error, "needed");
  if (needed !== undefined) {
    return lowBalanceLine(formatFake6529(locale, BigInt(needed), true));
  }
  return chainWavesErrorMessage(locale, error);
}

/**
 * Why the button waits, or null when it is ready: the node can't size the
 * request, the fee is still being worked out, or it couldn't be (this
 * flow's own refusals, such as one entry being too much work, in its words).
 */
function waitReason(
  sized: boolean,
  fee: { readonly known: boolean; readonly error: unknown }
): string | null {
  if (!sized) {
    return NOT_SIZED;
  }
  if (fee.known) {
    return null;
  }
  if (fee.error === null) {
    return WORKING_OUT_FEE;
  }
  return fee.error instanceof ChainOperationError &&
    fee.error.reason === "rejected"
    ? fee.error.message
    : FEE_UNKNOWN;
}

/** "Already settled", saying a charge whenever a block charged the request. */
function alreadyLine(locale: SupportedLocale, outcome: Outcome): string {
  if (outcome.charged !== true) {
    return ALREADY_SETTLED;
  }
  // What was paid, exactly: never rounded up past the charge.
  return outcome.feePaid === undefined
    ? ALREADY_CHARGED
    : alreadyPaidLine(
        formatDecimalString(locale, fake6529Input(BigInt(outcome.feePaid)))
      );
}

/**
 * What the last settle ended with, while it still says something: "Already
 * settled" stays (with what a block still charged), and a request that went
 * in says so once the result it counted is no longer the one due.
 */
function outcomeLine(
  locale: SupportedLocale,
  outcome: Outcome | null,
  due: boolean,
  occurrence: number
): string | null {
  if (outcome?.kind === "already") {
    return alreadyLine(locale, outcome);
  }
  return outcome !== null && (!due || occurrence !== outcome.occurrence)
    ? SETTLED
    : null;
}

/** Where a settle is, while the wallet or the 6529 Network has it. */
function progressLine(locale: SupportedLocale, stage: Stage): string | null {
  if (stage === "wallet") {
    return t(locale, "chainIdentity.action.signing");
  }
  return stage === "sending" ? t(locale, "chainIdentity.action.sending") : null;
}

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-primary-500 tw-bg-primary-500 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-white hover:tw-bg-primary-600 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50";

/** The due result: its name, its cost, and the button with why it waits. */
function DueBody({
  compact,
  label,
  feeText,
  plan,
  busy,
  reason,
  onSettle,
}: {
  readonly compact: boolean;
  readonly label: string | null;
  readonly feeText: string | null;
  readonly plan: SettlePlan | null;
  readonly busy: boolean;
  readonly reason: string | null;
  readonly onSettle: () => void;
}) {
  const fewer =
    feeText !== null && plan !== null && plan.fit < plan.offered
      ? fitLine(plan.fit)
      : null;
  let costs: ReactNode = null;
  if (!compact) {
    costs = (
      <>
        <p className="tw-m-0 tw-font-medium tw-text-iron-100">
          {feeText === null ? DUE_LINE_NO_FEE : dueLine(feeText)}
        </p>
        <p className="tw-m-0 tw-text-xs tw-text-iron-400">{PENDING_LINE}</p>
      </>
    );
  } else if (feeText !== null) {
    costs = <p className="tw-m-0">{costLine(feeText)}</p>;
  }
  return (
    <>
      {label !== null && (
        <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-100">
          {label}
        </h3>
      )}
      {costs}
      {fewer !== null && (
        <p className="tw-m-0 tw-text-xs tw-text-iron-400">{fewer}</p>
      )}
      <button
        type="button"
        className={BUTTON}
        disabled={busy || reason !== null}
        aria-busy={busy}
        onClick={onSettle}
      >
        {plan !== null && plan.counted > 0
          ? continueButton(plan.n, plan.m)
          : SETTLE_BUTTON}
      </button>
      {reason !== null && !busy && (
        <p className="tw-m-0 tw-text-xs tw-text-iron-400">{reason}</p>
      )}
    </>
  );
}

/**
 * A due result of a decision, and the button that settles it: its cost
 * first, then one wallet signature, then the request goes in and the page
 * waits until it is final. A large count takes several requests; the
 * button says which one is next.
 */
export default function SettleResultPanel({
  row,
  due,
  waveId,
  onRefresh,
  compact = false,
  label = null,
}: SettleResultPanelProps) {
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { address } = useSeizeConnectContext();
  const client = useQueryClient();
  const [stage, setStage] = useState<Stage>("idle");
  const [note, setNote] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const nodePlan = settlePlan(row);
  const wallet = address ? (address.toLowerCase() as Hex) : null;
  const fee = useQuery({
    queryKey: [
      "chain-settle",
      "fee",
      row.decisionId,
      row.occurrence,
      row.activeEntries,
      row.maxEntriesPerRequest,
      nodePlan?.counted ?? null,
      wallet,
    ],
    queryFn: async ({ signal }) =>
      (await loadSettleFlow()).estimateSettleFee(row, wallet, signal),
    enabled: due && nodePlan !== null,
    refetchInterval: FEE_REFRESH_MS,
    staleTime: FEE_REFRESH_MS,
    retry: false,
  });

  const outcomeText = outcomeLine(locale, outcome, due, row.occurrence);
  if (!due && outcomeText === null) {
    return null;
  }

  const refreshResults = () => {
    onRefresh();
    const refresh = () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: [QueryKey.WAVE_DECISIONS, { waveId }],
        }),
        invalidateCompetitionWave(client, waveId),
      ]);
    void refresh();
    scheduleIndexRefresh(refresh);
  };

  const settle = async () => {
    setNote(null);
    setOutcome(null);
    setStage("loading");
    try {
      const flow = await loadSettleFlow().catch(() => null);
      if (flow === null) {
        setNote(NOT_LOADED);
        return;
      }
      const account = config ? getAccount(config).address : undefined;
      if (!config || !account) {
        setNote(CONNECT_WALLET);
        return;
      }
      await flow.settleResult(
        config,
        account,
        { decisionId: row.decisionId, occurrence: row.occurrence },
        setStage
      );
      setOutcome({ kind: "sent", occurrence: row.occurrence });
      refreshResults();
    } catch (error) {
      if (isAlreadySettled(error)) {
        setOutcome({
          kind: "already",
          occurrence: row.occurrence,
          // A block's refusal: it ran the request and charged it.
          charged:
            error instanceof ChainOperationError && error.reason === "failed",
          feePaid: amountOn(error, "feePaid"),
        });
        refreshResults();
      } else {
        setNote(failureNote(locale, error));
      }
    } finally {
      setStage("idle");
    }
  };

  const progress = progressLine(locale, stage);
  return (
    <div
      data-decision={row.decisionId.toLowerCase()}
      className={
        compact
          ? "tw-space-y-2 tw-text-sm tw-text-iron-200"
          : "tw-space-y-3 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4 tw-text-sm tw-text-iron-200"
      }
    >
      {due && (
        <DueBody
          compact={compact}
          label={label}
          feeText={
            fee.data === undefined
              ? null
              : formatFake6529(locale, fee.data.fee, true)
          }
          plan={fee.data?.plan ?? nodePlan}
          busy={stage !== "idle"}
          reason={waitReason(nodePlan !== null, {
            known: fee.data !== undefined,
            error: fee.error,
          })}
          onSettle={() => void settle()}
        />
      )}
      <div aria-live="polite" className="tw-space-y-1">
        {progress !== null && (
          <p className="tw-m-0 tw-text-xs tw-text-iron-400">{progress}</p>
        )}
        {outcomeText !== null && (
          <p className="tw-m-0 tw-font-medium tw-text-iron-100">
            {outcomeText}
          </p>
        )}
        {note !== null && (
          <p role="alert" className="tw-m-0 tw-text-xs tw-text-red">
            {note}
          </p>
        )}
      </div>
    </div>
  );
}
