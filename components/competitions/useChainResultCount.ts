"use client";

import "@/i18n/namespaces/chain-identity";
import { useQuery } from "@tanstack/react-query";
import { useContext, useState } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { useChainSigner } from "@/components/chain-identity/useChainSigner";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import { settleRefusalWords } from "@/components/chain-waves/settleRefusalWords";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import { t } from "@/i18n/messages";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  readSettlement,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import type { StepStage } from "./chainDecisionSteps";

/** How often the page reads the clock again, so a sent count's wait ends. */
const CLOCK_TICK_MS = 15_000;

/** How a count ended: in a block, sent with no block yet, or not at all. */
type ChainCountOutcome = "counted" | "sent" | "failed";

export interface ChainResultCountState {
  /** Where the decision's next result stands at the head, once read. */
  readonly head: ChainSettlement | null;
  /** The read of where the result stands failed, and nothing was read. */
  readonly readFailed: boolean;
  /** Reads where the result stands again. */
  readonly reread: () => void;
  readonly stage: StepStage | null;
  /** Why the last count didn't go in; null when the wallet declined it. */
  readonly error: string | null;
  /** What the last count did, once it was sent. */
  readonly note: string | null;
  /**
   * The last count's fee at today's prices, once its draft was checked
   * and the wallet asked to sign it.
   */
  readonly fee: string | null;
  /** When a count sent from here and in no block yet expires, until then. */
  readonly sentUntil: number | null;
  /** A result is waiting and nothing sent from here is: a count can go. */
  readonly canCount: boolean;
  readonly clear: () => void;
  readonly count: (shown?: {
    readonly occurrence: number;
  }) => Promise<ChainCountOutcome>;
}

/**
 * A decision's due result on the 6529 Network and the write that counts
 * it, for the places a pending result blocks: the pause and resume of the
 * decision's admin, and a disqualification. It reads the result at the
 * head, and the count's writer loads on the first count. A count sent and
 * in no block yet holds the next one until it expires, so two can't both
 * land and one pay for nothing.
 */
export function useChainResultCount({
  decisionId,
  scope,
  queryScope,
  onCounted,
}: {
  readonly decisionId: Hex | null;
  /** 6529.io's id for the wave, which the pages hold the write under. */
  readonly scope: string;
  /** The page's scope of the read, which its own refreshes name. */
  readonly queryScope: unknown;
  /** Reads what the count changes again once a block holds it. */
  readonly onCounted?: (() => Promise<unknown>) | undefined;
}): ChainResultCountState {
  const locale = useBrowserLocale();
  const config = useContext(WagmiContext);
  const signer = useChainSigner();
  const settlement = useQuery({
    queryKey: [
      QueryKey.COMPETITION_RESOURCE,
      queryScope,
      "chain-settlement",
      decisionId,
    ],
    queryFn: ({ signal }) => readSettlement(decisionId as Hex, signal),
    enabled: decisionId !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const [stage, setStage] = useState<StepStage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [fee, setFee] = useState<bigint | null>(null);
  const [sentUntil, setSentUntil] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  // The clock matters only while a sent count waits for a block, and stops
  // once that wait is over.
  useVisibleInterval(
    () => {
      const current = Date.now();
      setNow(current);
      setSentUntil((until) =>
        until !== null && current >= until ? null : until
      );
    },
    sentUntil === null ? null : CLOCK_TICK_MS
  );
  const head = settlement.data ?? null;
  const waiting = sentUntil !== null && now < sentUntil;

  const count = async (shown?: {
    readonly occurrence: number;
  }): Promise<ChainCountOutcome> => {
    if (stage !== null || config === undefined || decisionId === null) {
      return "failed";
    }
    const signed: { expiresAt: number | null } = { expiresAt: null };
    setStage("preparing");
    setError(null);
    setNote(null);
    setFee(null);
    try {
      const wallet = signer(config);
      const writer = await import("@/lib/chain-waves/settlementWriter");
      await writer.countChainResult(config, wallet, {
        decisionId,
        scope,
        onStage: setStage,
        onFee: setFee,
        onSigned: (_txId, expiresAt) => {
          signed.expiresAt = expiresAt;
        },
        shown,
      });
      setSentUntil(null);
      setNote(t(locale, "chainIdentity.waves.decisionAdmin.done"));
      await Promise.all([settlement.refetch(), onCounted?.()]);
      return "counted";
    } catch (caught) {
      await settlement.refetch();
      if (
        caught instanceof ChainOperationError &&
        caught.reason === "timeout"
      ) {
        // It was sent and can still land: no second count from here
        // until it expires.
        setNote(caught.message);
        if (signed.expiresAt !== null) {
          setSentUntil(signed.expiresAt);
        }
        return "sent";
      }
      // Null when the wallet declined it: no line.
      setError(
        chainWavesErrorMessage(
          locale,
          caught,
          "settle",
          settleRefusalWords(locale)
        )
      );
      return "failed";
    } finally {
      setStage(null);
    }
  };

  return {
    head,
    readFailed: head === null && settlement.isError,
    reread: () => {
      void settlement.refetch();
    },
    stage,
    error,
    note,
    fee:
      fee === null
        ? null
        : t(locale, "chainIdentity.waves.settle.fee", {
            amount: formatFake6529(locale, fee, true),
          }),
    sentUntil: waiting ? sentUntil : null,
    canCount: !waiting && head?.due === true && config !== undefined,
    clear: () => {
      setError(null);
      setNote(null);
      setFee(null);
    },
    count,
  };
}
