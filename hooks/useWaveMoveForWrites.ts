"use client";

import { useWaveById } from "@/hooks/useWaveById";
import { useWavesMovePhase } from "@/hooks/useWavesMovePhase";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import { isWavesWritePausedPhase } from "@/lib/waves-move/schedule";
import type { WavesMoveWriteCheck } from "@/lib/waves-move/writeCheck";

interface WaveMoveForWrites {
  /** The object whose `stays_on_site` decides, or null when none says. */
  readonly source: unknown;
  readonly writeCheck: WavesMoveWriteCheck;
}

/**
 * Where a wave's votes, entries and withdrawals go, by the wave's own word:
 * the first of `sources` that carries `stays_on_site` (a drop's wave, its
 * decision). From the freeze, when none says, the wave itself is read
 * before any write: "checking" until it answers, and "unavailable" when it
 * can't be read or doesn't say, so a write is refused instead of going to
 * 6529.io on a guess. Before the freeze nothing is read.
 */
export function useWaveMoveForWrites(
  waveId: string,
  sources: readonly unknown[]
): WaveMoveForWrites {
  const phase = useWavesMovePhase();
  const said = sources.find((source) => waveMoveSignal(source) !== null);
  const needsRead = said === undefined && isWavesWritePausedPhase(phase);
  const { wave, isError } = useWaveById(waveId, { enabled: needsRead });
  if (said !== undefined) {
    return { source: said, writeCheck: "known" };
  }
  if (!needsRead) {
    return { source: null, writeCheck: "known" };
  }
  // A placeholder kept from another wave says nothing about this one.
  const read = wave?.id === waveId ? wave : undefined;
  if (read !== undefined && waveMoveSignal(read) !== null) {
    return { source: read, writeCheck: "known" };
  }
  return {
    source: null,
    writeCheck: read !== undefined || isError ? "unavailable" : "checking",
  };
}
