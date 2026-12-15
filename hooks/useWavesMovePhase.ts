"use client";

import { useSyncExternalStore } from "react";
import {
  useWavesMoveScope,
  useWavesMoveWriteCheck,
} from "@/components/waves-move/WavesMoveScope";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  isChainPollsEnabled,
  isChainWavesEnabled,
  isWavesWriteClosed,
  type WavesChainWrite,
} from "@/lib/chain-waves/config";
import {
  getNextWavesMoveChangeMs,
  getWavesMovePhase,
  getWavesMoveSchedule,
  isWavesWritePausedPhase,
  MAX_TIMER_DELAY_MS,
  type WavesMovePhase,
} from "@/lib/waves-move/schedule";

const getPhaseNow = (): WavesMovePhase =>
  getWavesMovePhase(Date.now(), getWavesMoveSchedule());

// Every control on a page follows the same two instants, so they share one
// timer instead of one each.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

const armTimer = () => {
  const now = Date.now();
  const next = getNextWavesMoveChangeMs(now, getWavesMoveSchedule());
  if (next === null) {
    return;
  }
  timer = setTimeout(
    () => {
      timer = undefined;
      for (const listener of [...listeners]) {
        listener();
      }
      if (listeners.size > 0) {
        armTimer();
      }
    },
    Math.min(Math.max(next - now, 0) + 1, MAX_TIMER_DELAY_MS)
  );
};

// A suspended tab or app runs no timers; reread the phase when it returns.
const onVisible = () => {
  if (document.visibilityState !== "visible") {
    return;
  }
  for (const listener of [...listeners]) {
    listener();
  }
};

const subscribe = (onChange: () => void): (() => void) => {
  listeners.add(onChange);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", onVisible);
  }
  if (timer === undefined) {
    armTimer();
  }
  return () => {
    listeners.delete(onChange);
    if (listeners.size > 0) {
      return;
    }
    document.removeEventListener("visibilitychange", onVisible);
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
};

// The server and the first client render show no phase, so the markup they
// make always matches; the clock's phase follows right after hydration.
const getServerPhase = (): WavesMovePhase => "none";

/**
 * The phase of the move to the 6529 Network (lib/waves-move/schedule.ts),
 * updated when the freeze and the switch-on pass while the page is open.
 */
export function useWavesMovePhase(): WavesMovePhase {
  return useSyncExternalStore(subscribe, getPhaseNow, getServerPhase);
}

/**
 * Whether a waves write is closed, following the clock: from the freeze,
 * until it opens again on the 6529 Network. With `kind`, the write opens at
 * the switch-on in builds with the chain flows on, at the call sites whose
 * change sends it there; without a kind (new waves, and anything not yet
 * sent to the 6529 Network) it stays closed. Inside a wave that stays on
 * 6529.io nothing is closed; while a page still checks its wave
 * (`useWavesMoveWriteCheck`), the wave isn't taken as staying.
 */
export function useWavesWritesPaused(kind?: WavesChainWrite): boolean {
  const phase = useWavesMovePhase();
  const scope = useWavesMoveScope();
  const writeCheck = useWavesMoveWriteCheck();
  const stays = scope === "stays" && writeCheck === "known";
  return !stays && isWavesWriteClosed(phase, kind);
}

/**
 * Whether waves writes go to the 6529 Network now. Inside a wave that stays
 * on 6529.io they keep going to 6529.io's API, which keeps taking them.
 */
export function useChainWavesActive(): boolean {
  const phase = useWavesMovePhase();
  const scope = useWavesMoveScope();
  return scope !== "stays" && phase === "moved" && isChainWavesEnabled();
}

/**
 * Whether new polls made here go to the 6529 Network now: waves writes do
 * (above), and this build makes polls there (isChainPollsEnabled).
 */
export function useChainPollsActive(): boolean {
  return useChainWavesActive() && isChainPollsEnabled();
}

/**
 * Whether this part of the page is in a wave that moved to the 6529
 * Network, from the switch-on: `wave`, when it says, else the wave around.
 * The lines for what 6529.io can't do there yet show only then, and never
 * in a wave that stays or outside any wave.
 */
export function useWaveMovedToChain(wave?: unknown): boolean {
  const phase = useWavesMovePhase();
  const scope = useWavesMoveScope();
  const signal = wave === undefined ? null : waveMoveSignal(wave);
  const moves = signal ?? scope === "moves";
  return phase === "moved" && moves;
}

/**
 * Whether creating a wave is closed for the move: from the freeze, wherever
 * it starts, inside a staying wave too, since a new wave would move.
 */
export function useWaveCreationPaused(): boolean {
  return isWavesWritePausedPhase(useWavesMovePhase());
}

/**
 * Whether new waves and subwaves are made on the 6529 Network now: from the
 * switch-on, in builds with the chain flows on, wherever the form opens.
 * Curation waves on a profile stay closed (`useWaveCreationPaused`).
 */
export function useWaveCreationOnChain(): boolean {
  const phase = useWavesMovePhase();
  return phase === "moved" && !isWavesWriteClosed(phase, "newWaves");
}

/**
 * "Paused for the move to the 6529 Network." while those writes are closed,
 * in the viewer's locale; null otherwise.
 */
export function useWavesPausedReason(kind?: WavesChainWrite): string | null {
  const locale = useBrowserLocale();
  return useWavesWritesPaused(kind) ? t(locale, "wavesMove.paused") : null;
}

/**
 * For a poll in a wave that moved, made before the freeze and still open
 * then: the freeze, when the move closed it on the 6529 Network without
 * carrying its ballots, though 6529.io's copy may still show it open. Null
 * before the switch-on, outside a moving wave, and for any other poll.
 */
export function usePollClosedByMove(
  poll: { readonly closing_time: number } | null | undefined,
  createdAtMs: number
): number | null {
  const phase = useWavesMovePhase();
  const scope = useWavesMoveScope();
  const schedule = getWavesMoveSchedule();
  if (
    !poll ||
    phase !== "moved" ||
    scope !== "moves" ||
    schedule === null ||
    createdAtMs >= schedule.freezeAtMs
  ) {
    return null;
  }
  return poll.closing_time > schedule.freezeAtMs ? schedule.freezeAtMs : null;
}
