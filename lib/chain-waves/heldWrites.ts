import type { InBlockRecord } from "./inBlock";

/** A wallet as records keep it: lowercase, or null when there is none. */
export const walletKey = (wallet: unknown): string | null =>
  typeof wallet === "string" && wallet !== "" ? wallet.toLowerCase() : null;

/**
 * Refused in a block the node says isn't final: followed on, its fee not
 * yet certain, but nothing says it is done and nothing is held for it.
 */
export const isRefusedInBlock = (record: InBlockRecord): boolean =>
  record.phase === "in_block" && record.resultName !== null;

/**
 * What the pages read from the writes followed in this browser: the entry
 * a wave holds back until its block is final, and the votes to keep
 * showing until 6529.io's lists have them. Each belongs to the wallet that
 * signed it: a page reads only its viewer's (`viewer`, the connected
 * wallet; null with none, or while acting as a proxy, when it reads none).
 */

/** Whether a write signed by `wallet` is the viewer's. */
const isViewers = (
  wallet: string | null,
  viewer: string | null | undefined
): boolean => {
  const mine = walletKey(viewer);
  return mine !== null && wallet === mine;
};

/**
 * Waiting for its block to be final, and not refused: a refusal in a block
 * the node says isn't final yet is followed on, but nothing says it is done
 * and nothing is held or shown for it.
 */
const isWaiting = (record: InBlockRecord): boolean =>
  (record.phase === "in_block" || record.phase === "waiting") &&
  record.resultName === null;

/**
 * The viewer's entry in wave `waveId` (6529.io's id) a block took and
 * whose block isn't final yet, the newest when there are more; null with
 * none. While there is one, another entry there waits, in every form and
 * tab.
 */
export function heldEntryIn(
  records: readonly InBlockRecord[],
  waveId: string | null | undefined,
  viewer: string | null | undefined
): InBlockRecord | null {
  return newestHeldIn(records, "SubmissionCreate", waveId, viewer);
}

/**
 * The viewer's new decision in wave `waveId` (6529.io's id) a block took
 * and whose block isn't final yet, the newest when there are more; null
 * with none. While there is one, the page offers to open it, not to make
 * a second one.
 */
export function heldDecisionIn(
  records: readonly InBlockRecord[],
  waveId: string | null | undefined,
  viewer: string | null | undefined
): InBlockRecord | null {
  return newestHeldIn(records, "DecisionCreate", waveId, viewer);
}

/**
 * The viewer's newest step 2 (DECISION_OPEN) in `waveId` that a block
 * holds and whose block isn't final yet; null with none. While there is
 * one, the page follows it as step 2 and offers nothing that would open or
 * make a decision again.
 */
export function heldDecisionOpenIn(
  records: readonly InBlockRecord[],
  waveId: string | null | undefined,
  viewer: string | null | undefined
): InBlockRecord | null {
  return newestHeldIn(records, "DecisionOpen", waveId, viewer);
}

function newestHeldIn(
  records: readonly InBlockRecord[],
  primaryType: string,
  waveId: string | null | undefined,
  viewer: string | null | undefined
): InBlockRecord | null {
  if (!waveId) {
    return null;
  }
  let newest: InBlockRecord | null = null;
  for (const record of records) {
    if (
      record.primaryType === primaryType &&
      record.scope === waveId &&
      isWaiting(record) &&
      isViewers(record.wallet, viewer) &&
      (newest === null || record.seenAt > newest.seenAt)
    ) {
      newest = record;
    }
  }
  return newest;
}

/** Where a vote shown over 6529.io's lists stands, for its hover detail. */
export type VoteStage = "in_block" | "waiting" | "final";

/** A shown vote's stage, with the amount it is for. */
export interface VoteStageOf {
  readonly stage: VoteStage;
  readonly amount: number;
  /**
   * The block it is in, when the record says: a read of the chain at or
   * above it counts it (lib/chain-waves/headCache.ts).
   */
  readonly height?: number;
}

/**
 * The stage of each of the viewer's votes shown over 6529.io's lists, by
 * drop, the newest vote on a drop winning: "in_block" or "waiting" while
 * followed, "final" while kept after final. None for a refusal.
 */
export function voteStagesOf(
  records: readonly InBlockRecord[],
  recent: readonly RecentVote[],
  nowMs: number,
  viewer: string | null | undefined
): Map<string, VoteStageOf> {
  const stages = new Map<string, VoteStageOf & { at: number }>();
  const put = (
    dropId: string,
    stage: VoteStage,
    amount: number,
    at: number,
    height: number | undefined
  ) => {
    const known = stages.get(dropId);
    if (known === undefined || at >= known.at) {
      stages.set(dropId, {
        stage,
        amount,
        at,
        ...(height === undefined ? {} : { height }),
      });
    }
  };
  for (const vote of recent) {
    if (vote.until > nowMs && isViewers(vote.wallet, viewer)) {
      put(vote.dropId, "final", vote.amount, vote.seenAt, vote.height);
    }
  }
  for (const record of records) {
    if (
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.amount !== null &&
      isWaiting(record) &&
      isViewers(record.wallet, viewer)
    ) {
      const waiting = record.phase === "waiting";
      put(
        record.scope,
        waiting ? "waiting" : "in_block",
        record.amount,
        record.seenAt,
        waiting ? undefined : record.height
      );
    }
  }
  return new Map(
    [...stages].map(([dropId, { stage, amount, height }]) => [
      dropId,
      height === undefined ? { stage, amount } : { stage, amount, height },
    ])
  );
}

let voteStages: ReadonlyMap<string, VoteStageOf> = new Map();
const voteStageListeners = new Set<() => void>();

/** Sets the votes' stages; the displays that show them hear the change. */
export function setVoteStages(next: ReadonlyMap<string, VoteStageOf>): void {
  const same =
    next.size === voteStages.size &&
    [...next].every(([dropId, { stage, amount, height }]) => {
      const known = voteStages.get(dropId);
      return (
        known?.stage === stage &&
        known.amount === amount &&
        known.height === height
      );
    });
  if (same) {
    return;
  }
  voteStages = next;
  for (const listener of [...voteStageListeners]) {
    listener();
  }
}

/** Hears the votes' stages change; returns the unsubscribe. */
export function subscribeVoteStages(listener: () => void): () => void {
  voteStageListeners.add(listener);
  return () => {
    voteStageListeners.delete(listener);
  };
}

/** The stage of the viewer's vote on a drop, with its amount, or null. */
export const voteStageOf = (dropId: string): VoteStageOf | null =>
  voteStages.get(dropId) ?? null;

/** A vote whose block is final, shown until 6529.io's index has read it. */
export interface RecentVote {
  readonly dropId: string;
  readonly amount: number;
  /** When it was first seen in a block: the newest vote on a drop wins. */
  readonly seenAt: number;
  readonly until: number;
  /** The wallet that signed it, as records keep it. */
  readonly wallet: string | null;
  /** The final block it is in. */
  readonly height?: number;
}

/**
 * The viewer's own votes to show over 6529.io's lists, by drop: each vote
 * followed until final, then each recent final one until `until`; the
 * newest vote on a drop wins.
 */
export function pendingVotes(
  records: readonly InBlockRecord[],
  recent: readonly RecentVote[],
  nowMs: number,
  viewer: string | null | undefined
): Map<string, number> {
  const votes = new Map<string, { amount: number; at: number }>();
  const put = (dropId: string, amount: number, at: number) => {
    const known = votes.get(dropId);
    if (known === undefined || at >= known.at) {
      votes.set(dropId, { amount, at });
    }
  };
  for (const vote of recent) {
    if (vote.until > nowMs && isViewers(vote.wallet, viewer)) {
      put(vote.dropId, vote.amount, vote.seenAt);
    }
  }
  for (const record of records) {
    if (
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.amount !== null &&
      isWaiting(record) &&
      isViewers(record.wallet, viewer)
    ) {
      put(record.scope, record.amount, record.seenAt);
    }
  }
  return new Map([...votes].map(([dropId, { amount }]) => [dropId, amount]));
}
