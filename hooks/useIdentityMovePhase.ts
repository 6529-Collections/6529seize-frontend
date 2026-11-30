"use client";

import {
  createContext,
  createElement,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import {
  getIdentityFreezeAtMs,
  getIdentityMovePhase,
  getNextIdentityMoveChangeMs,
  isIdentityEditingPausedPhase,
  type IdentityMovePhase,
} from "@/lib/identity-move/schedule";

// setTimeout fires at once for delays above 2^31 - 1 ms (about 24.8 days).
const MAX_TIMER_DELAY_MS = 2_147_483_647;

const getPhaseAt = (nowMs: number): IdentityMovePhase =>
  getIdentityMovePhase(nowMs, getIdentityFreezeAtMs());

const getPhaseNow = (): IdentityMovePhase => getPhaseAt(Date.now());

// When the server rendered the page. The browser's clock can sit on the other
// side of the freeze or the switch-on, so hydration reads the phase at this
// instant, as the server did, and moves to the browser's clock after it.
const IdentityMoveRenderTimeContext = createContext<number | null>(null);

/**
 * Carries the server's render time into the page. The root layout renders
 * it once, with Date.now() on the server. A later server render of the
 * layout (a refresh) doesn't replace it: a part of the page that hydrates
 * late still needs the time its HTML was rendered at.
 */
export function IdentityMoveRenderTimeProvider({
  renderedAtMs,
  children,
}: {
  readonly renderedAtMs: number;
  readonly children: ReactNode;
}) {
  const [firstRenderedAtMs] = useState(renderedAtMs);
  return createElement(
    IdentityMoveRenderTimeContext,
    { value: firstRenderedAtMs },
    children
  );
}

const subscribe = (onChange: () => void): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    const now = Date.now();
    const next = getNextIdentityMoveChangeMs(now, getIdentityFreezeAtMs());
    if (next === null) {
      return;
    }
    timer = setTimeout(
      () => {
        onChange();
        schedule();
      },
      Math.min(Math.max(next - now, 0) + 1, MAX_TIMER_DELAY_MS)
    );
  };
  schedule();
  return () => {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  };
};

/**
 * The phase of the move to the 6529 Network (lib/identity-move/schedule.ts),
 * updated when the freeze and the switch-on pass while the page is open.
 * The server renders, and the browser hydrates, the phase at the page's
 * render time; from then on it follows the browser's clock. Without
 * IdentityMoveRenderTimeProvider both sides read their own clocks.
 */
export function useIdentityMovePhase(): IdentityMovePhase {
  const renderedAtMs = useContext(IdentityMoveRenderTimeContext);
  return useSyncExternalStore(
    subscribe,
    getPhaseNow,
    renderedAtMs === null ? getPhaseNow : () => getPhaseAt(renderedAtMs)
  );
}

/** Whether 6529.io's own identity edits are closed, following the clock. */
export function useIdentityEditingPaused(): boolean {
  return isIdentityEditingPausedPhase(useIdentityMovePhase());
}

/**
 * Whether identity changes go through the 6529 Network now: the chain flows
 * are on in this build and the switch-on has passed.
 */
export function useChainIdentityActive(): boolean {
  return useIdentityMovePhase() === "moved" && isChainIdentityEnabled();
}

/** Whether REP and NIC rating is closed: paused, with no chain path. */
export function useRatingPaused(): boolean {
  const phase = useIdentityMovePhase();
  return (
    isIdentityEditingPausedPhase(phase) &&
    !(phase === "moved" && isChainIdentityEnabled())
  );
}
