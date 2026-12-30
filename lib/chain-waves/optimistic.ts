import type { ApiCompetitionCreditBudget } from "@/generated/models/ApiCompetitionCreditBudget";
import type { Hex } from "viem";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { isRefusedInBlock } from "./heldWrites";
import type { InBlockPhase } from "./inBlock";

/**
 * The drop as the viewer's chain vote leaves it, for the caches until
 * 6529.io's index reads the vote from the chain: its total, its voter count
 * and the viewer's own vote move; everything else stays as it was.
 */
export function withViewerVote(drop: ApiDrop, amount: number): ApiDrop {
  const old = drop.context_profile_context?.rating ?? 0;
  const ratersDelta = (amount !== 0 ? 1 : 0) - (old !== 0 ? 1 : 0);
  return {
    ...drop,
    rating: drop.rating - old + amount,
    realtime_rating: drop.realtime_rating - old + amount,
    raters_count: Math.max(0, drop.raters_count + ratersDelta),
    context_profile_context: drop.context_profile_context
      ? { ...drop.context_profile_context, rating: amount }
      : drop.context_profile_context,
  };
}

/**
 * A decision's credit after the viewer's chain vote: the vote, and the
 * credit spent and left, move by the vote's change in size.
 */
export function budgetAfterVote(
  budget: ApiCompetitionCreditBudget,
  amount: number
): ApiCompetitionCreditBudget {
  const change = Math.abs(amount) - Math.abs(budget.current_vote ?? 0);
  return {
    ...budget,
    current_vote: amount,
    spent: budget.spent === null ? null : budget.spent + change,
    remaining: budget.remaining === null ? null : budget.remaining - change,
  };
}

/**
 * How long 6529.io's index takes to read a final block, about: it reads
 * once a minute; then refetch.
 */
const INDEX_REFRESH_DELAY_MS = 75_000;

/** A linked poll can read counts now. The index supplies attribution later. */
export function refreshLinkedPoll(refresh: () => unknown): void {
  scheduleIndexRefresh(refresh);
  void Promise.resolve()
    .then(refresh)
    .catch(() => undefined);
}

/**
 * Refetches once 6529.io's index has likely read the write: it reads only
 * final blocks, so the wait starts once the writes this page follows are
 * final (lib/chain-waves/inBlockWatch.ts). Refetching sooner would bring
 * back the vote as it was and undo what the page shows.
 */
export function scheduleIndexRefresh(
  refresh: () => unknown,
  delayMs: number = INDEX_REFRESH_DELAY_MS
): void {
  const later = () => {
    setTimeout(() => {
      // A refresh that fails, at once or later, is left to the next natural
      // refetch.
      new Promise((resolve) => {
        resolve(refresh());
      }).catch(() => undefined);
    }, delayMs);
  };
  // The follower loads on the first wait; if it can't, nothing is followed
  // here to wait for.
  const wait = async (): Promise<void> => {
    const { afterInBlockSettled } = await import("./inBlockWatch");
    afterInBlockSettled(later);
  };
  wait().catch(later);
}

/**
 * Resolves once 6529.io's index has likely listed a write this page
 * follows: its block final, then the index's read. With how it ended
 * otherwise (refused, its time passed with its block not kept), at once;
 * null when it isn't followed or `txId` names no transaction.
 * `onPhase` hears each move of the write meanwhile (back to waiting for a
 * block, in one again), so a page holding it can say where it is;
 * `refused` when a block not final refused it: nothing says it is done.
 */
export async function whenIndexHasRead(
  txId: Hex | null | undefined,
  onPhase?: (phase: InBlockPhase, refused: boolean) => void
): Promise<InBlockPhase | null> {
  if (typeof txId !== "string" || !txId.startsWith("0x")) {
    return null;
  }
  const { inBlockOutcome, subscribeInBlock } = await import("./inBlockWatch");
  const stop =
    onPhase === undefined
      ? undefined
      : subscribeInBlock((record) => {
          if (record.txId.toLowerCase() === txId.toLowerCase()) {
            onPhase(record.phase, isRefusedInBlock(record));
          }
        });
  try {
    const outcome = await inBlockOutcome(txId);
    if (outcome === "final") {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, INDEX_REFRESH_DELAY_MS);
      });
    }
    return outcome;
  } finally {
    stop?.();
  }
}
