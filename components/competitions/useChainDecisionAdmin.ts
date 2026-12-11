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
 * the page that only shows where the decision stands.
 */
export function useChainDecisionAdmin(
  competition: ApiCompetition,
  readRights = true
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
  });
  const pauses = state.data?.pauses ?? [];
  const manager = rights.data?.manager === true;
  const controller = rights.data?.controller === true;
  const status = decision?.status ?? null;
  const resumable =
    manager && decision !== null && !decision.due
      ? pauseToResume(pauses, now)
      : null;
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
    canPause:
      manager &&
      decision !== null &&
      status === "published" &&
      isCountedDecision(decision) &&
      !decision.due &&
      pauseBlocked(pauses, now) === null,
    canArchive:
      manager &&
      decision !== null &&
      (status === "draft" ||
        ((status === "published" || status === "ended") && controller)) &&
      (decision.designation ?? 0) === 0,
  };
}
