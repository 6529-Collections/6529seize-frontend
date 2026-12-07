"use client";

import { useCallback, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useChainViewer } from "@/components/chain-waves/useChainViewer";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  useChainWavesActive,
  useWaveMovedToChain,
} from "@/hooks/useWavesMovePhase";
import type { WaveDocumentEdit } from "@/lib/chain-waves/waveDocument";
import type { ChainWaveSettingsReceipt } from "@/lib/chain-waves/waveSettings";

const MANAGER_KEY = "chain-wave-manager";
const MANAGER_STALE_MS = 60_000;

interface WaveChainSettings {
  /**
   * The wave moved to the 6529 Network and this build sends its settings
   * there: the editors follow the chain's rule, not 6529.io's.
   */
  readonly onChain: boolean;
  /**
   * The connected wallet's identity may sign the wave's settings: its
   * controller or a member of its admin group. False while it is read.
   */
  readonly canSign: boolean;
  /**
   * The chain's answer: "loading" while it is read, "unknown" when the
   * gateway can't say, "none" outside a moved wave or with no wallet.
   */
  readonly manager: "loading" | "yes" | "no" | "unknown" | "none";
  /** Saves document fields on the 6529 Network with the connected wallet. */
  readonly save: (edit: WaveDocumentEdit) => Promise<ChainWaveSettingsReceipt>;
}

/**
 * A moved wave's settings on the 6529 Network: whether the connected wallet
 * may change them under the chain's rule, and the write that does. The
 * chain code loads only when a moved wave's settings are shown. `ask`
 * false reads nothing (the answer is "none"): the wave header, shown on
 * every wave, asks only for someone 6529.io lists as the wave's admin, so
 * every wave view doesn't cost the gateway four reads.
 */
export function useWaveChainSettings(
  wave: ApiWave,
  { ask = true }: { readonly ask?: boolean } = {}
): WaveChainSettings {
  const chainActive = useChainWavesActive();
  const moved = useWaveMovedToChain(wave);
  const onChain = chainActive && moved;
  const viewer = useChainViewer();
  const config = useContext(WagmiContext);
  const queryClient = useQueryClient();
  const enabled = ask && onChain && viewer !== null;
  const { data, isPending, isError } = useQuery({
    queryKey: [MANAGER_KEY, wave.id, viewer],
    queryFn: async ({ signal }) => {
      const { chainWaveManager } = await import(
        "@/lib/chain-waves/waveSettings"
      );
      return chainWaveManager(wave.id, viewer as Hex, signal);
    },
    enabled,
    staleTime: MANAGER_STALE_MS,
    retry: 1,
  });
  let manager: WaveChainSettings["manager"] = "none";
  if (enabled) {
    if (isPending) {
      manager = "loading";
    } else if (isError) {
      manager = "unknown";
    } else if (data === null) {
      // A wallet with no identity on the 6529 Network signs nothing there.
      manager = "no";
    } else if (data.manager === null) {
      manager = "unknown";
    } else {
      manager = data.manager ? "yes" : "no";
    }
  }

  const save = useCallback(
    async (edit: WaveDocumentEdit): Promise<ChainWaveSettingsReceipt> => {
      const { ChainOperationError } = await import(
        "@/lib/chain-identity/operation"
      );
      if (!config || viewer === null) {
        throw new ChainOperationError(
          "signer_mismatch",
          "Connect your wallet to change this wave's settings on the 6529 Network."
        );
      }
      const { writeChainWaveSettings } = await import(
        "@/lib/chain-waves/waveSettings"
      );
      try {
        return await writeChainWaveSettings(config, viewer as Hex, {
          waveId: wave.id,
          edit,
        });
      } finally {
        await queryClient.invalidateQueries({
          queryKey: [MANAGER_KEY, wave.id],
        });
      }
    },
    [config, queryClient, viewer, wave.id]
  );

  return { onChain, canSign: manager === "yes", manager, save };
}
