"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { Hex } from "viem";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  isCountedDecision,
  keptPauses,
  pauseBlocked,
  pausedAt,
  pauseToResume,
  pauseWaitsFor,
  resumeWaitsFor,
} from "@/lib/chain-waves/decisionPauses";
import { apiChainId } from "@/lib/chain-waves/entryGateway";
import {
  wavesGateway,
  type ChainDecision,
  type ChainPause,
} from "@/lib/chain-waves/gateway";
import { chainIdOf, LegacyObjectKind } from "@/lib/chain-waves/ids";
import { competitionScope } from "@/services/api/competitions-api";

/**
 * A decision in a wave that moved to the 6529 Network, as its admin page
 * reads it there: the decision and its pauses at the head, for everyone;
 * and, for a wave admin with a wallet connected and no proxy active,
 * whether that wallet's identity manages the wave and is its controller.
 * The reads sit under the competition's [QueryKey.COMPETITION_RESOURCE]
 * scope, so refreshing the competition refreshes them.
 */

/**
 * Why a wave manager's pause or resume control waits instead of showing.
 * A result is being counted, or one is due too soon for the write to land
 * before it: the chain refuses either from that time until the result is
 * counted, and still takes the fee. Or a pause sent from the page hasn't
 * reached a block yet, and can't after `until`.
 */
export type ChainPauseWait =
  | { readonly kind: "counting" }
  | { readonly kind: "result"; readonly at: number }
  | { readonly kind: "sent"; readonly until: number };

/** What the admin shows, as the hook works it out. */
export interface ChainDecisionAdminState {
  /** The decision's chain id, or null when its ids name none. */
  readonly decisionId: Hex | null;
  /** The decision at the head, or null before the read or when absent. */
  readonly decision: ChainDecision | null;
  /** Its pauses that held or will hold results, newest first. */
  readonly pauses: readonly ChainPause[];
  readonly loading: boolean;
  readonly error: boolean;
  readonly refetch: () => Promise<unknown>;
  /** Whether a pause holds the decision's results now. */
  readonly pausedNow: boolean;
  /** The pause a manager's Resume removes now, or null. */
  readonly resumable: ChainPause | null;
  /** That pause hasn't started, so removing it cancels it. */
  readonly resumeCancels: boolean;
  /** Whether the connected wallet may add a pause now. */
  readonly canPause: boolean;
  /** Why the pause or resume control waits now, or null. */
  readonly pauseWait: ChainPauseWait | null;
  /** Whether the connected wallet may archive the decision now. */
  readonly canArchive: boolean;
}

/** How often the page reads the clock again, so a pause's start shows. */
const CLOCK_TICK_MS = 15_000;

/** The decision's chain id: the API's, else the import's derived id. */
export const chainDecisionIdOf = (competition: ApiCompetition): Hex | null =>
  apiChainId(competition) ??
  chainIdOf(competition.id, LegacyObjectKind.DECISION);

const same = (a: Hex, b: Hex): boolean => a.toLowerCase() === b.toLowerCase();

/**
 * `readRights` false skips the connected wallet's rights, for a part of
 * the page that only shows where the decision stands. `pauseSentUntil`:
 * a pause the page sent that no block has taken yet expires then (ms),
 * and no second one is offered before it.
 */
export function useChainDecisionAdmin(
  competition: ApiCompetition,
  {
    readRights = true,
    pauseSentUntil = null,
  }: {
    readonly readRights?: boolean | undefined;
    readonly pauseSentUntil?: number | null | undefined;
  } = {}
): ChainDecisionAdminState {
  const decisionId = chainDecisionIdOf(competition);
  const scope = competitionScope({
    waveId: competition.wave_id,
    competitionId: competition.id,
  });
  const [now, setNow] = useState(Date.now);
  useVisibleInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
  const state = useQuery({
    queryKey: [
      QueryKey.COMPETITION_RESOURCE,
      scope,
      "chain-decision-admin",
      decisionId,
    ],
    queryFn: async ({ signal }) => {
      const id = decisionId as Hex;
      const [decision, pauses] = await Promise.all([
        wavesGateway.getDecision(id, signal),
        wavesGateway.getDecisionPauses(id, signal),
      ]);
      return { decision, pauses: keptPauses(pauses?.pauses ?? []) };
    },
    enabled: decisionId !== null,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const wallet = useChainViewer();
  const decision = state.data?.decision ?? null;
  const waveId = decision?.waveId ?? null;
  const rights = useQuery({
    queryKey: [
      QueryKey.COMPETITION_RESOURCE,
      scope,
      "chain-decision-rights",
      waveId,
      wallet,
    ],
    queryFn: async ({ signal }) => {
      const identity = await chainGateway.getIdentityByWallet(
        wallet as Hex,
        signal
      );
      if (!identity) {
        return { manager: false, controller: false };
      }
      const [wave, found] = await Promise.all([
        wavesGateway.getWave(waveId as Hex, signal),
        wavesGateway.getWaveRights(waveId as Hex, identity.principalId, signal),
      ]);
      return {
        manager: found?.isManager === true,
        controller:
          wave !== null && same(wave.controller, identity.principalId),
      };
    },
    enabled:
      readRights &&
      competition.permissions.administer &&
      wallet !== null &&
      waveId !== null,
    staleTime: 60_000,
    retry: false,
    // Nothing else reads the rights again, and the app doesn't refetch on
    // focus, so a failed read tries again every 30 s.
    refetchInterval: (query) =>
      query.state.status === "error" ? 30_000 : false,
  });
  const pauses = state.data?.pauses ?? [];
  const manager = rights.data?.manager === true;
  const controller = rights.data?.controller === true;
  const status = decision?.status ?? null;
  const pauseControl = pauseControlAt(
    manager ? decision : null,
    pauses,
    now,
    pauseSentUntil
  );
  const resumable = pauseControl.resumable;
  return {
    decisionId,
    decision,
    pauses,
    loading: state.isLoading,
    error: state.isError,
    refetch: state.refetch,
    pausedNow: pausedAt(pauses, now),
    resumable,
    resumeCancels: resumable !== null && resumable.start > now,
    canPause: pauseControl.canPause,
    pauseWait: pauseControl.wait,
    canArchive:
      manager &&
      decision !== null &&
      (status === "draft" ||
        ((status === "published" || status === "ended") && controller)) &&
      (decision.designation ?? 0) === 0,
  };
}

/**
 * The pause or resume control a wave manager gets at `nowMs`, for
 * `decision` (null for anyone else). Resume comes when a pause holds
 * results or is to start, else Pause when one can be added. Either waits,
 * with the reason, while the chain would refuse it. Only a published
 * decision has a result time to wait for, so Resume on an ended or
 * archived one waits only for a count in progress.
 */
function pauseControlAt(
  decision: ChainDecision | null,
  pauses: readonly ChainPause[],
  nowMs: number,
  pauseSentUntil: number | null
): {
  readonly resumable: ChainPause | null;
  readonly canPause: boolean;
  readonly wait: ChainPauseWait | null;
} {
  const none = { resumable: null, canPause: false, wait: null };
  if (decision === null) {
    return none;
  }
  const counting = { ...none, wait: { kind: "counting" } as const };
  const target = pauseToResume(pauses, nowMs);
  if (target !== null) {
    if (decision.due) {
      return counting;
    }
    const resultAt = resumeWaitsFor(decision, nowMs);
    return resultAt === null
      ? { ...none, resumable: target }
      : { ...none, wait: { kind: "result", at: resultAt } };
  }
  if (
    decision.status !== "published" ||
    !isCountedDecision(decision) ||
    pauseBlocked(pauses, nowMs) !== null
  ) {
    return none;
  }
  if (decision.due) {
    return counting;
  }
  if (pauseSentUntil !== null && nowMs < pauseSentUntil) {
    return { ...none, wait: { kind: "sent", until: pauseSentUntil } };
  }
  const resultAt = pauseWaitsFor(decision, nowMs);
  return resultAt === null
    ? { ...none, canPause: true }
    : { ...none, wait: { kind: "result", at: resultAt } };
}
