"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import {
  rememberDropWave,
  rememberWaveMove,
  waveMoveSignal,
} from "@/lib/waves-move/scope";
import type { WavesMoveWriteCheck } from "@/lib/waves-move/writeCheck";

/**
 * Whether the wave a part of the page belongs to moves to the 6529 Network:
 * "moves", "stays", or "none" outside any wave (the waves list, creating a
 * wave), where the move's site-wide pause applies.
 */
type WavesMoveScopeValue = "moves" | "stays" | "none";

const WavesMoveScopeContext = createContext<WavesMoveScopeValue>("none");

const WavesMoveWriteCheckContext = createContext<WavesMoveWriteCheck>("known");

/** The move's scope where a control is: its wave's, or "none". */
export function useWavesMoveScope(): WavesMoveScopeValue {
  return useContext(WavesMoveScopeContext);
}

/**
 * Whether writes here know where their wave's changes go
 * (lib/waves-move/writeCheck.ts). The vote and entry writers refuse, before
 * anything is signed, while it is anything but "known".
 */
export function useWavesMoveWriteCheck(): WavesMoveWriteCheck {
  return useContext(WavesMoveWriteCheckContext);
}

/**
 * Scopes the notice and the paused writes inside to one wave: a wave the
 * API says stays on 6529.io pauses nothing and shows no notice. A wave
 * whose object doesn't say keeps the scope around it, or stays when there
 * is none. Without a wave id it changes nothing. `dropId` lets the request
 * guard tell a drop's wave later. `writeCheck` is for a scope that reads its
 * wave before writing: "checking" or "unavailable" while it has no word; a
 * scope without a word of its own otherwise keeps the check around it.
 */
export function WavesMoveScope({
  wave,
  waveId,
  dropId = null,
  writeCheck,
  children,
}: {
  readonly wave: unknown;
  readonly waveId: string | null | undefined;
  readonly dropId?: string | null | undefined;
  readonly writeCheck?: WavesMoveWriteCheck | undefined;
  readonly children: ReactNode;
}) {
  const around = useContext(WavesMoveScopeContext);
  const aroundCheck = useContext(WavesMoveWriteCheckContext);
  const signal = waveMoveSignal(wave);
  let scope: WavesMoveScopeValue;
  if (!waveId) {
    // No wave here (a list, a page before its wave loads): the scope around.
    scope = around;
  } else if (signal !== null) {
    scope = signal ? "moves" : "stays";
  } else {
    scope = around === "none" ? "stays" : around;
  }
  let check: WavesMoveWriteCheck;
  if (writeCheck !== undefined && writeCheck !== "known") {
    check = writeCheck;
  } else if (waveId && signal !== null) {
    check = "known";
  } else {
    check = aroundCheck;
  }

  useEffect(() => {
    if (!waveId) {
      return;
    }
    if (signal !== null) {
      rememberWaveMove(waveId, signal);
    }
    if (dropId) {
      rememberDropWave(dropId, waveId);
    }
  }, [waveId, signal, dropId]);

  return (
    <WavesMoveScopeContext.Provider value={scope}>
      <WavesMoveWriteCheckContext.Provider value={check}>
        {children}
      </WavesMoveWriteCheckContext.Provider>
    </WavesMoveScopeContext.Provider>
  );
}
