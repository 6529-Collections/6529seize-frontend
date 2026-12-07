"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWaveMovedToChain } from "@/hooks/useWavesMovePhase";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";

/**
 * Shows a wave that moved to the 6529 Network with everyone's votes as the
 * chain's head has them, not only once final: its open decisions'
 * leaderboards are read at the head while the wave is on screen
 * (lib/chain-waves/headBoard.ts, loaded on the first moved wave).
 */
export function useChainHeadBoard(
  wave:
    | { readonly id: string; readonly chain_id?: string | null | undefined }
    | undefined
): void {
  const queryClient = useQueryClient();
  const moved = useWaveMovedToChain(wave);
  const waveId = moved ? wave?.id : undefined;
  const chainId = wave?.chain_id ?? null;
  useEffect(() => {
    if (!waveId || !isChainWavesEnabled()) {
      return;
    }
    let stop: (() => void) | undefined;
    let closed = false;
    import("@/lib/chain-waves/headBoard")
      .then(({ followWaveHead }) => {
        if (!closed) {
          stop = followWaveHead(queryClient, waveId, chainId);
        }
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, [queryClient, waveId, chainId]);
}
