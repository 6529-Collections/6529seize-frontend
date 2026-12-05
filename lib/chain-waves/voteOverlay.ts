import type { QueryClient } from "@tanstack/react-query";
import {
  findCachedDrops,
  isCachedDropQuery,
  updateDropInCachedDrops,
} from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import { pendingVotes, type RecentVote } from "./heldWrites";
import {
  followedInBlock,
  subscribeInBlock,
  subscribeInBlockChanges,
} from "./inBlockWatch";
import { withViewerVote } from "./optimistic";

/**
 * Keeps the viewer's own votes on screen until 6529.io's lists have them.
 * 6529.io's index reads only final blocks, so a refetch before then (a
 * window coming back into focus, a socket update, a reload) brings back
 * the vote as it was; each vote followed in this browser is put back over
 * it, and once final kept a little longer, until the index has read it.
 */

/** How long a final vote is kept over the lists: the index reads each minute. */
const RECENT_MS = 2 * 60 * 1000;

/**
 * Puts each vote in `votes` (amount by drop id) over the cached drops that
 * show another vote of the viewer; returns how many drops changed.
 */
export function applyPendingVotes(
  queryClient: QueryClient,
  votes: ReadonlyMap<string, number>
): number {
  const found = findCachedDrops(queryClient, new Set(votes.keys()));
  let changed = 0;
  for (const [dropId, drop] of found) {
    const amount = votes.get(dropId);
    const context = drop.context_profile_context;
    if (amount === undefined || !context || context.rating === amount) {
      continue;
    }
    updateDropInCachedDrops(queryClient, withViewerVote(drop, amount), {
      mergeWithExisting: true,
    });
    changed += 1;
  }
  return changed;
}

/**
 * Starts keeping the votes over `queryClient`'s cached drops: at once,
 * whenever cached drops load, and whenever the followed writes change.
 * Returns the stop.
 */
export function startVoteOverlay(queryClient: QueryClient): () => void {
  let recent: RecentVote[] = [];
  let queued = false;
  const run = () => {
    queued = false;
    const nowMs = Date.now();
    recent = recent.filter((vote) => vote.until > nowMs);
    applyPendingVotes(
      queryClient,
      pendingVotes(followedInBlock(), recent, nowMs)
    );
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      setTimeout(run, 0);
    }
  };
  const stopMoves = subscribeInBlock((record) => {
    if (
      record.phase === "final" &&
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.amount !== null
    ) {
      recent.push({
        dropId: record.scope,
        amount: record.amount,
        seenAt: record.seenAt,
        until: Date.now() + RECENT_MS,
      });
    }
  });
  const stopChanges = subscribeInBlockChanges(queue);
  const stopCache = queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === "updated" &&
      event.action.type === "success" &&
      isCachedDropQuery(event.query.queryKey)
    ) {
      queue();
    }
  });
  queue();
  return () => {
    stopMoves();
    stopChanges();
    stopCache();
  };
}
