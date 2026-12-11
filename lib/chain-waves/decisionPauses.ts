import type { ChainDecision, ChainPause } from "./gateway";

/**
 * Where a decision's pauses on the 6529 Network stand at a time, for the
 * page and for the writers' checks before signing (P61 1.16). A pause has
 * ended at time t when its `end` isn't 0 and is at or before t; a pause
 * removed before it started never held results.
 */

/** Rule version 7's `maxLivePauses` (0x0666): pauses not ended at once. */
export const MAX_LIVE_PAUSES = 16;

/**
 * Whether the decision counts results, the only kind a pause can be added
 * to: RANK with a result time (P61 1.16 `counted`). The gateway's own
 * answer when it gives one.
 */
export function isCountedDecision(decision: ChainDecision): boolean {
  if (typeof decision.counted === "boolean") {
    return decision.counted;
  }
  const firstResult = decision.config["firstResult"];
  return (
    decision.kind === "rank" &&
    (typeof firstResult === "string" || typeof firstResult === "number") &&
    String(firstResult) !== "0"
  );
}

/** The pauses that held or will hold results, newest first. */
export const keptPauses = (
  pauses: readonly ChainPause[]
): readonly ChainPause[] =>
  pauses
    .filter((pause) => pause.status === "active")
    .sort((a, b) => b.pauseId - a.pauseId);

/** Whether the pause hasn't ended at `nowMs`. */
export const pauseNotEnded = (pause: ChainPause, nowMs: number): boolean =>
  pause.status === "active" && (pause.end === 0 || pause.end > nowMs);

/** Whether the pause holds results at `nowMs`. */
export const pauseHolds = (pause: ChainPause, nowMs: number): boolean =>
  pauseNotEnded(pause, nowMs) && pause.start <= nowMs;

/** Whether results are paused at `nowMs`. */
export const pausedAt = (
  pauses: readonly ChainPause[],
  nowMs: number
): boolean => pauses.some((pause) => pauseHolds(pause, nowMs));

/**
 * The pause Resume removes at `nowMs`: the one holding results then (the
 * latest to start, when several do), else the next to start; null when
 * every pause has ended.
 */
export function pauseToResume(
  pauses: readonly ChainPause[],
  nowMs: number
): ChainPause | null {
  const notEnded = pauses.filter((pause) => pauseNotEnded(pause, nowMs));
  const holding = notEnded
    .filter((pause) => pause.start <= nowMs)
    .sort((a, b) => b.start - a.start);
  if (holding[0] !== undefined) {
    return holding[0];
  }
  return [...notEnded].sort((a, b) => a.start - b.start)[0] ?? null;
}

/**
 * Whether a pause this site adds would be refused or pointless at `nowMs`:
 * one that runs until resumed hasn't ended ("open"), or the decision holds
 * as many pauses not ended as the chain takes ("limit").
 */
export function pauseBlocked(
  pauses: readonly ChainPause[],
  nowMs: number
): "open" | "limit" | null {
  const notEnded = pauses.filter((pause) => pauseNotEnded(pause, nowMs));
  if (notEnded.some((pause) => pause.end === 0)) {
    return "open";
  }
  return notEnded.length >= MAX_LIVE_PAUSES ? "limit" : null;
}
