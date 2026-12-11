import { RESULT_MARGIN_MS, resultDueAt } from "./entryEdit";
import type { ChainDecision, ChainPause } from "./gateway";

/**
 * Where a decision's pauses on the 6529 Network stand at a time, for the
 * page and for the writers' checks before signing (P61 1.16). A pause has
 * ended at time t when its `end` isn't 0 and is at or before t; a pause
 * removed before it started never held results.
 */

/**
 * Rule version 7's `maxLivePauses` (0x0666): pauses not ended at once. The
 * rule set can set it from 1 to 64, and the gateway doesn't serve it. So a
 * lower value shows only as the chain's PAUSE_LIMIT refusal.
 */
export const MAX_LIVE_PAUSES = 16;

/**
 * How long after the draft a pause added here starts. The chain refuses a
 * new pause that starts before its block's time, and the draft expires at
 * the start, so this is the time the wallet and a block have.
 */
export const PAUSE_LEAD_MS = 120_000;

/**
 * The gateway drafts a write to expire an hour after its own time when it
 * is given no expiresAt (chain-api `VALID_MS`).
 */
const DRAFT_VALID_MS = 3_600_000;

/** The least time a resume's draft is given before its expiry. */
export const RESUME_MIN_WINDOW_MS = 60_000;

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

/**
 * The next result time the chain holds a pause or resume to, which only a
 * PUBLISHED decision has. An ENDED decision keeps its last result time,
 * and an ARCHIVED one keeps the time it had, but the chain counts neither
 * on schedule, so they hold nothing back.
 */
const scheduledResultAt = (decision: ChainDecision): number | null =>
  decision.status === "published" ? resultDueAt(decision) : null;

/**
 * The result time a pause sent at `nowMs` waits for, or null when it can
 * go. The chain refuses a pause in a block from a published decision's
 * next result time until that result is counted (RESULT_PENDING), and
 * still takes its fee. A pause that lands in time but starts after that
 * result doesn't stop it either. So a pause is offered and signed only
 * when it starts at least RESULT_MARGIN_MS before the next result time.
 */
export function pauseWaitsFor(
  decision: ChainDecision,
  nowMs: number
): number | null {
  const dueAt = scheduledResultAt(decision);
  return dueAt !== null && dueAt < nowMs + PAUSE_LEAD_MS + RESULT_MARGIN_MS
    ? dueAt
    : null;
}

/**
 * The expiresAt a resume drafted at `nowMs` carries: RESULT_MARGIN_MS
 * before a published decision's next result time. The chain refuses a
 * removal in a block from that time until the result is counted, and
 * still takes its fee. Null when the gateway's own hour ends first, and
 * for a decision that isn't published.
 */
export function resumeExpiresAt(
  decision: ChainDecision,
  nowMs: number
): number | null {
  const dueAt = scheduledResultAt(decision);
  if (dueAt === null) {
    return null;
  }
  const latest = dueAt - RESULT_MARGIN_MS;
  return latest < nowMs + DRAFT_VALID_MS ? latest : null;
}

/**
 * The result time a resume sent at `nowMs` waits for: one so near that
 * its draft would have less than RESUME_MIN_WINDOW_MS. Null when it can go.
 */
export function resumeWaitsFor(
  decision: ChainDecision,
  nowMs: number
): number | null {
  const expiresAt = resumeExpiresAt(decision, nowMs);
  return expiresAt !== null && expiresAt - nowMs < RESUME_MIN_WINDOW_MS
    ? scheduledResultAt(decision)
    : null;
}
