import type { QueryClient } from "@tanstack/react-query";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import {
  pendingVotes,
  setVoteStages,
  voteStagesOf,
  walletKey,
} from "./heldWrites";
import type { InBlockRecord } from "./inBlock";
import {
  followedInBlock,
  subscribeInBlock,
  subscribeInBlockChanges,
} from "./inBlockWatch";
import { withViewerVote } from "./optimistic";
import {
  keepFinalVote,
  readKept,
  subscribeReturnedVotes,
  writeKept,
  type KeptVote,
} from "./voteOverlayStorage";

/**
 * Keeps the viewer's own votes on screen until 6529.io's lists have them.
 * 6529.io's index reads only final blocks, so a refetch before then (a
 * window coming back into focus, a socket update, a reload) brings back
 * the vote as it was; each vote followed in this browser is put back over
 * it, and once final kept, in every tab and across reloads, until a list
 * 6529.io sends shows it.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A drop as the lists hold it: its id and the viewer's vote on it. */
const dropVote = (
  value: Record<string, unknown>
): { readonly id: string; readonly rating: number } | null => {
  const id = value["id"];
  const context = value["context_profile_context"];
  return typeof id === "string" &&
    isRecord(context) &&
    typeof context["rating"] === "number"
    ? { id, rating: context["rating"] }
    : null;
};

/** Calls `visit` with every drop object in `value`. */
function eachDrop(
  value: unknown,
  visit: (drop: Record<string, unknown>) => void
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      eachDrop(item, visit);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  for (const item of Object.values(value)) {
    eachDrop(item, visit);
  }
  if (dropVote(value) !== null) {
    visit(value);
  }
}

/**
 * The viewer's vote each drop in `value` shows, by drop id, from data
 * 6529.io just sent: what its index has read. Drop objects the cache held
 * before (`known`) are skipped: loading another page of a list keeps its
 * earlier pages as they were, the overlay's own votes among them.
 */
function indexedVotes(
  value: unknown,
  known: WeakSet<object>,
  out: Map<string, number>
): void {
  eachDrop(value, (drop) => {
    const vote = dropVote(drop);
    if (vote !== null && !known.has(drop)) {
      out.set(vote.id, vote.rating);
    }
  });
}

/**
 * The vote to put on a cached copy of a drop, or undefined when it needs
 * none: a drop with a vote here, its own totals, and the viewer's vote
 * shown as another amount.
 */
function voteFor(
  value: Record<string, unknown>,
  votes: ReadonlyMap<string, number>
): number | undefined {
  const id = value["id"];
  const amount = typeof id === "string" ? votes.get(id) : undefined;
  const context = value["context_profile_context"];
  return amount !== undefined &&
    typeof value["rating"] === "number" &&
    typeof value["realtime_rating"] === "number" &&
    typeof value["raters_count"] === "number" &&
    isRecord(context) &&
    context["rating"] !== amount
    ? amount
    : undefined;
}

/**
 * The cached data with each copy of a voted drop that shows another vote
 * moved to the viewer's vote, from that copy's own fields; the same object
 * when nothing changed. `count` hears each copy changed.
 */
function withVotes(
  value: unknown,
  votes: ReadonlyMap<string, number>,
  count: () => void
): unknown {
  if (Array.isArray(value)) {
    const next = value.map((item) => withVotes(item, votes, count));
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (!isRecord(value)) {
    return value;
  }
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    next[key] = withVotes(item, votes, count);
    changed ||= next[key] !== item;
  }
  const own = changed ? next : value;
  const amount = voteFor(own, votes);
  if (amount === undefined) {
    return own;
  }
  count();
  return withViewerVote(own as unknown as ApiDrop, amount);
}

/**
 * Puts each vote in `votes` (amount by drop id) on every cached copy of
 * its drop that shows another vote of the viewer; returns how many copies
 * changed. A list and the drop's own query can hold copies of different
 * ages, so each copy moves from its own totals and keeps its own fields:
 * nothing is taken from one copy into another.
 */
export function applyPendingVotes(
  queryClient: QueryClient,
  votes: ReadonlyMap<string, number>
): number {
  if (votes.size === 0) {
    return 0;
  }
  let changed = 0;
  const count = () => {
    changed += 1;
  };
  for (const key of CACHED_DROP_QUERY_KEYS) {
    for (const [queryKey, data] of queryClient.getQueriesData({
      queryKey: [key],
    })) {
      // Only a query whose data moves is written: a write tells the
      // query's listeners, this overlay among them.
      const next = withVotes(data, votes, count);
      if (next !== data) {
        queryClient.setQueryData(queryKey, next);
      }
    }
  }
  return changed;
}

/** Whether a query holds drops the votes are kept over. */
const isCachedDropQuery = (queryKey: readonly unknown[]): boolean =>
  (CACHED_DROP_QUERY_KEYS as readonly unknown[]).includes(queryKey[0]);

/**
 * Starts keeping `viewer`'s votes (the connected wallet's) over
 * `queryClient`'s cached drops: at once, whenever cached drops load, and
 * whenever the followed writes change. A vote whose block is final stays
 * until a list 6529.io sends shows the viewer's vote on that drop at that
 * amount, or ten minutes after final; a vote the chain refused is never kept.
 * With no viewer (no wallet, or a proxy) nothing is kept. Returns the stop.
 */
export function startVoteOverlay(
  queryClient: QueryClient,
  viewer: string | null
): () => void {
  if (viewer === null) {
    return () => undefined;
  }
  // This tab's copy, for when storage is blocked.
  let kept: KeptVote[] = readKept(Date.now(), []);
  // Queries 6529.io answered since the last run, before the overlay.
  const fresh = new Set<string>();
  // The drop objects the cache holds, as last seen while a vote is kept.
  const known = new WeakSet<object>();
  const isViewers = (vote: KeptVote) =>
    walletKey(vote.wallet) === walletKey(viewer);
  const remember = () => {
    for (const key of CACHED_DROP_QUERY_KEYS) {
      for (const [, data] of queryClient.getQueriesData({ queryKey: [key] })) {
        eachDrop(data, (drop) => known.add(drop));
      }
    }
  };
  let queued = false;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    queued = false;
    const nowMs = Date.now();
    const stored = readKept(nowMs, kept);
    const indexed = new Map<string, number>();
    // Fresh lists are read only while the viewer has a vote kept.
    if (stored.some(isViewers)) {
      for (const queryHash of fresh) {
        indexedVotes(
          queryClient.getQueryCache().get(queryHash)?.state.data,
          known,
          indexed
        );
      }
    }
    fresh.clear();
    // The viewer's votes a fresh list shows at their amount are read.
    kept = stored.filter(
      (vote) => !isViewers(vote) || indexed.get(vote.dropId) !== vote.amount
    );
    if (kept.length !== stored.length) {
      writeKept(kept);
    }
    const records = followedInBlock();
    applyPendingVotes(queryClient, pendingVotes(records, kept, nowMs, viewer));
    setVoteStages(voteStagesOf(records, kept, nowMs, viewer));
    if (kept.some(isViewers)) {
      remember();
    }
    // A final vote's detail goes when it is no longer kept.
    clearTimeout(expiry);
    if (kept.length > 0) {
      const next = Math.min(...kept.map((vote) => vote.until));
      expiry = setTimeout(run, Math.max(0, next - nowMs));
    }
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      setTimeout(run, 0);
    }
  };
  const onFinalVote = (record: InBlockRecord) => {
    const next = keepFinalVote(record, kept);
    if (next !== null) {
      remember();
      kept = next;
    }
    queue();
  };
  const stopMoves = subscribeInBlock(onFinalVote);
  const stopReturnedVotes = subscribeReturnedVotes(onFinalVote);
  const stopChanges = subscribeInBlockChanges(queue);
  const stopCache = queryClient.getQueryCache().subscribe((event) => {
    if (
      event.type === "updated" &&
      event.action.type === "success" &&
      isCachedDropQuery(event.query.queryKey as readonly unknown[])
    ) {
      // A list 6529.io sent, not the overlay's own write.
      if (event.action.manual !== true) {
        fresh.add(event.query.queryHash);
      }
      queue();
    }
  });
  queue();
  return () => {
    stopMoves();
    stopReturnedVotes();
    stopChanges();
    stopCache();
    clearTimeout(expiry);
    setVoteStages(new Map());
  };
}
