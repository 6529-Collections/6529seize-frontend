"use client";

import "@/i18n/namespaces/chain-identity";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useCallback, useContext, useState, useSyncExternalStore } from "react";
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
  countHeldUntil,
  countHoldsSnapshot,
  subscribeCountHolds,
} from "@/lib/chain-waves/countHolds";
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
  /**
   * The latest read of where the result stands failed, after this block
   * opened, and nothing was read since, also while a read again is out.
   */
  readonly readFailed: boolean;
  /** "Try again" was pressed after a failed read, and that read is out. */
  readonly rereading: boolean;
  /** "Try again" was pressed, and that read failed too. */
  readonly readFailedAgain: boolean;
  /** Reads again, unless the read the last press started is out. */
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
  /**
   * When a count this browser sent that no block has taken yet expires,
   * until then.
   */
  readonly sentUntil: number | null;
  /** A result is waiting and no count this browser sent is: one can go. */
  readonly canCount: boolean;
  readonly clear: () => void;
  readonly count: (shown?: {
    readonly occurrence: number;
  }) => Promise<ChainCountOutcome>;
}

/**
 * The failures a decision's read already had when the block opened, kept
 * for that decision: a failure from an earlier visit isn't said again.
 */
function useFailuresAtMount(decisionId: Hex | null, failures: number): number {
  const [opened, setOpened] = useState({ decisionId, failures });
  if (opened.decisionId !== decisionId) {
    setOpened({ decisionId, failures });
  }
  return opened.decisionId === decisionId ? opened.failures : failures;
}

/**
 * A failed read of where the result stands, and "Try again": whether the
 * read failed, whether the read a press started is out, and whether that
 * read failed too.
 */
function useReadAgain(
  settlement: UseQueryResult<ChainSettlement | null>,
  decisionId: Hex | null
): Pick<
  ChainResultCountState,
  "readFailed" | "rereading" | "readFailedAgain" | "reread"
> {
  // The failures counted when "Try again" was last pressed, for which
  // decision, and when a read had last answered. Until a read answers
  // again, the next failure is the press's own, and is said once more.
  const [retried, setRetried] = useState<{
    readonly decisionId: Hex | null;
    readonly failures: number;
    readonly answeredAt: number;
  } | null>(null);
  if (retried !== null && retried.decisionId !== decisionId) {
    setRetried(null);
  }
  const failuresAtMount = useFailuresAtMount(
    decisionId,
    settlement.errorUpdateCount
  );
  const head = settlement.data ?? null;
  // A read that has nothing yet clears its failure when it reads again. The
  // failure here holds from a failed read until a read answers, so "Try
  // again" stays, with focus, while the read again is out. It counts only
  // when it is the latest answer, and came after this block opened.
  const readFailed =
    head === null &&
    settlement.errorUpdatedAt > settlement.dataUpdatedAt &&
    settlement.errorUpdateCount > failuresAtMount;
  // The failures at the press, while nothing has been read since it. The
  // read the page makes every 30 seconds is no press.
  const pressedAt =
    retried !== null &&
    retried.decisionId === decisionId &&
    retried.answeredAt === settlement.dataUpdatedAt
      ? retried.failures
      : null;
  const rereading =
    readFailed &&
    settlement.isFetching &&
    settlement.errorUpdateCount === pressedAt;
  const readFailedAgain =
    readFailed &&
    pressedAt !== null &&
    settlement.errorUpdateCount > pressedAt;

  return {
    readFailed,
    rereading,
    readFailedAgain,
    reread: () => {
      if (!rereading) {
        setRetried({
          decisionId,
          failures: settlement.errorUpdateCount,
          answeredAt: settlement.dataUpdatedAt,
        });
        void settlement.refetch();
      }
    },
  };
}

/**
 * A decision's due result on the 6529 Network and the write that counts
 * it, for the places a pending result blocks: the pause and resume of the
 * decision's admin, and a disqualification. It reads the result at the
 * head, and the count's writer loads on the first count. A count sent and
 * in no block yet holds the next one of that result until it expires, in
 * every page and tab of this browser and across a reload, so two can't
 * both land and one pay for nothing.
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
  const [now, setNow] = useState(Date.now);
  const { readFailed, rereading, readFailedAgain, reread } = useReadAgain(
    settlement,
    decisionId
  );
  // The counts this browser signed that no block has taken yet, from any
  // page or tab (countHolds.ts): a remount or a reload keeps them. Each
  // change reads the clock again, so a count signed after this page opened
  // is read against the time it was signed.
  const subscribe = useCallback(
    (listener: () => void) =>
      subscribeCountHolds(() => {
        setNow(Date.now());
        listener();
      }),
    []
  );
  const holds = useSyncExternalStore(subscribe, countHoldsSnapshot, () => null);
  const head = settlement.data ?? null;
  const sentUntil = countHeldUntil(head, now, holds);
  // The clock matters only while a sent count waits for a block, and stops
  // once that wait is over.
  useVisibleInterval(
    () => {
      setNow(Date.now());
    },
    sentUntil === null ? null : CLOCK_TICK_MS
  );

  const count = async (shown?: {
    readonly occurrence: number;
  }): Promise<ChainCountOutcome> => {
    if (stage !== null || config === undefined || decisionId === null) {
      return "failed";
    }
    setStage("preparing");
    setError(null);
    setNote(null);
    setFee(null);
    try {
      try {
        const wallet = signer(config);
        const writer = await import("@/lib/chain-waves/settlementWriter");
        await writer.countChainResult(config, wallet, {
          decisionId,
          scope,
          onStage: setStage,
          onFee: setFee,
          shown,
        });
      } catch (caught) {
        await settlement.refetch();
        if (
          caught instanceof ChainOperationError &&
          caught.reason === "timeout"
        ) {
          // It was sent and can still land: the writer holds it, and no
          // page of this browser counts again until it expires. The writer
          // gives a timeout only once the wallet has signed.
          setNote(t(locale, "chainIdentity.waves.settle.own.pending"));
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
      }
      setNote(t(locale, "chainIdentity.waves.decisionAdmin.done"));
      try {
        await Promise.all([settlement.refetch(), onCounted?.()]);
      } catch {
        // The count is in a block: a read after it that fails doesn't
        // undo it, and the page reads again on its own.
      }
      return "counted";
    } finally {
      setStage(null);
    }
  };

  return {
    head,
    readFailed,
    rereading,
    readFailedAgain,
    reread,
    stage,
    error,
    note,
    fee:
      fee === null
        ? null
        : t(locale, "chainIdentity.waves.settle.fee", {
            amount: formatFake6529(locale, fee, true),
          }),
    sentUntil,
    canCount: sentUntil === null && head?.due === true && config !== undefined,
    clear: () => {
      setError(null);
      setNote(null);
      setFee(null);
    },
    count,
  };
}
