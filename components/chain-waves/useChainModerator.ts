"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { resolveWave } from "@/lib/chain-waves/ids";
import { useChainViewer } from "./useChainViewer";

/** How long a wave's answer about the viewer's rights is reused. */
const RIGHTS_STALE_MS = 60_000;

/**
 * Whether the connected wallet's identity moderates the wave on the 6529
 * Network: a manager of the open wave, or the holder of a live MODERATOR
 * grant there, as the gateway reads it at the head. A gateway that doesn't
 * name moderators still names managers, who are moderators too. False with
 * no wallet connected, while acting as a proxy, while the reads run, and
 * when any of them fails. `waveId` is 6529.io's id for the wave or its
 * chain id. Every entry of a wave shares the answer.
 */
export function useChainModerator(waveId: string): boolean {
  const wallet = useChainViewer();
  const rights = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "wave-moderator", waveId, wallet],
    queryFn: async ({ signal }) => {
      const identity = await chainGateway.getIdentityByWallet(
        wallet as Hex,
        signal
      );
      if (!identity) {
        return false;
      }
      const wave = await resolveWave(waveId, signal);
      if (wave.status !== "open") {
        return false;
      }
      const found = await wavesGateway.getWaveRights(
        wave.waveId,
        identity.principalId,
        signal
      );
      return (found?.isModerator ?? found?.isManager) === true;
    },
    enabled: wallet !== null,
    staleTime: RIGHTS_STALE_MS,
    retry: false,
  });
  return rights.data === true;
}
