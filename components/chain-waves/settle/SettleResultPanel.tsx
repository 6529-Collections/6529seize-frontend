"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useState } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { chainRefusalName } from "@/components/chain-identity/chainErrorMessage";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import type { SettleStage } from "@/lib/chain-waves/settle";
import { settlePlan, type ChainSettlement } from "@/lib/chain-waves/settlement";
import { invalidateCompetitionWave } from "@/services/api/competitions-api";
import { loadSettleFlow } from "./loadSettleFlow";
import {
  ALREADY_SETTLED,
  CONNECT_WALLET,
  continueButton,
  DUE_LINE_NO_FEE,
  dueLine,
  lowBalanceLine,
  NOT_LOADED,
  PENDING_LINE,
  SETTLE_BUTTON,
  SETTLED,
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
   * Under a refusal that already says the result is due: the button and
   * what it ends with, without the due lines or the fee.
   */
  readonly compact?: boolean | undefined;
}

/** The fee is worked out again at most once a minute. */
const FEE_REFRESH_MS = 60_000;
const DECIMAL = /^\d+$/;

type Stage = "idle" | "loading" | SettleStage;

interface Outcome {
  readonly kind: "already" | "sent";
  readonly occurrence: number;
}

/** Someone else's request counted the result first. */
const isAlreadySettled = (error: unknown): boolean => {
  const name = chainRefusalName(error);
  return name === "RESULT_NOT_DUE" || name === "DECISION_NOT_OPEN";
};

/** What to say after a settle that didn't go in; null when it was declined. */
function failureNote(locale: SupportedLocale, error: unknown): string | null {
  const needed =
    error instanceof ChainOperationError ? error.values["needed"] : undefined;
  if (needed !== undefined && DECIMAL.test(needed)) {
    return lowBalanceLine(formatFake6529(locale, BigInt(needed), true));
  }
  return chainWavesErrorMessage(locale, error);
}

const BUTTON =
  "tw-inline-flex tw-min-h-11 tw-items-center tw-justify-center tw-rounded-lg tw-border tw-border-solid tw-border-primary-500 tw-bg-primary-500 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-white hover:tw-bg-primary-600 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50";

/**
 * A due result of a decision, and the button that settles it: one wallet
 * signature, then the request goes in and the page waits until it is
 * final. A large count takes several requests; the button says which one
 * is next.
 */
export default function SettleResultPanel({
  row,
  due,
  waveId,
  onRefresh,
  compact = false,
}: SettleResultPanelProps) {
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const { address } = useSeizeConnectContext();
  const client = useQueryClient();
  const [stage, setStage] = useState<Stage>("idle");
  const [note, setNote] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const plan = settlePlan(row);
  const wallet = address ? (address.toLowerCase() as Hex) : null;
  const request = {
    decisionId: row.decisionId,
    occurrence: row.occurrence,
    maxEntries: plan.maxEntries,
  };
  const fee = useQuery({
    queryKey: ["chain-settle", "fee", request, wallet],
    queryFn: async ({ signal }) =>
      (await loadSettleFlow()).estimateSettleFee(request, wallet, signal),
    enabled: due && !compact,
    refetchInterval: FEE_REFRESH_MS,
    staleTime: FEE_REFRESH_MS,
    retry: 1,
  });

  // "Already settled" stays; a request that went in says so once the
  // result it counted is no longer the one due.
  let outcomeText: string | null = null;
  if (outcome?.kind === "already") {
    outcomeText = ALREADY_SETTLED;
  } else if (
    outcome !== null &&
    (!due || row.occurrence !== outcome.occurrence)
  ) {
    outcomeText = SETTLED;
  }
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
        setOutcome({ kind: "already", occurrence: row.occurrence });
        refreshResults();
      } else {
        setNote(failureNote(locale, error));
      }
    } finally {
      setStage("idle");
    }
  };

  const busy = stage !== "idle";
  const feeText =
    fee.data === undefined ? null : formatFake6529(locale, fee.data, true);
  let progress: string | null = null;
  if (stage === "wallet") {
    progress = t(locale, "chainIdentity.action.signing");
  } else if (stage === "sending") {
    progress = t(locale, "chainIdentity.action.sending");
  }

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
        <>
          {!compact && (
            <>
              <p className="tw-m-0 tw-font-medium tw-text-iron-100">
                {feeText === null ? DUE_LINE_NO_FEE : dueLine(feeText)}
              </p>
              <p className="tw-m-0 tw-text-xs tw-text-iron-400">
                {PENDING_LINE}
              </p>
            </>
          )}
          <button
            type="button"
            className={BUTTON}
            disabled={busy}
            aria-busy={busy}
            onClick={() => void settle()}
          >
            {plan.counted > 0 ? continueButton(plan.n, plan.m) : SETTLE_BUTTON}
          </button>
        </>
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
