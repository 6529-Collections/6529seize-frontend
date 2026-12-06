import type { QueryClient } from "@tanstack/react-query";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import {
  pendingVotes,
  setVoteStages,
  voteStagesOf,
  walletKey,
  type RecentVote,
} from "./heldWrites";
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
 * it, and once final kept, in every tab and across reloads, until a list
 * 6529.io sends shows it.
 */

/**
 * The longest a final vote is kept when no list shows it: finality trails
 * the head by minutes and the index reads final blocks about once a minute,
 * so this only stops a vote no list ever loads from staying for good.
 */
const KEPT_MS = 60 * 60 * 1000;

/** The final votes kept, shared by this browser's tabs and kept on reload. */
const KEPT_KEY = "6529.chainWaves.keptVotes.v1";

/** A final vote kept until 6529.io's lists show it: one per transaction. */
interface KeptVote extends RecentVote {
  readonly txId: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isKeptVote = (value: unknown): value is KeptVote =>
  isRecord(value) &&
  typeof value["txId"] === "string" &&
  typeof value["dropId"] === "string" &&
  typeof value["amount"] === "number" &&
  typeof value["seenAt"] === "number" &&
  typeof value["until"] === "number" &&
  (value["wallet"] === null || typeof value["wallet"] === "string");

/**
 * The kept votes in storage still within their time; `fallback` when
 * storage can't be read.
 */
function readKept(nowMs: number, fallback: readonly KeptVote[]): KeptVote[] {
  try {
    const parsed: unknown = JSON.parse(
      globalThis.localStorage.getItem(KEPT_KEY) ?? "[]"
    );
    return (Array.isArray(parsed) ? parsed : [])
      .filter(isKeptVote)
      .filter((vote) => vote.until > nowMs);
  } catch {
    return fallback.filter((vote) => vote.until > nowMs);
  }
}

function writeKept(votes: readonly KeptVote[]): void {
  try {
    if (votes.length === 0) {
      globalThis.localStorage.removeItem(KEPT_KEY);
    } else {
      globalThis.localStorage.setItem(KEPT_KEY, JSON.stringify(votes));
    }
  } catch {
    // Blocked storage: this tab keeps its own until it closes.
  }
}

/**
 * The viewer's vote each drop in `value` shows, by drop id, from data
 * 6529.io just sent: what its index has read.
 */
function indexedVotes(value: unknown, out: Map<string, number>): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      indexedVotes(item, out);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  for (const item of Object.values(value)) {
    indexedVotes(item, out);
  }
  const id = value["id"];
  const context = value["context_profile_context"];
  if (
    typeof id === "string" &&
    isRecord(context) &&
    typeof context["rating"] === "number"
  ) {
    out.set(id, context["rating"]);
  }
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
 * amount, or KEPT_MS after final; a vote the chain refused is never kept.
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
  let queued = false;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    queued = false;
    const nowMs = Date.now();
    const stored = readKept(nowMs, kept);
    const indexed = new Map<string, number>();
    for (const queryHash of fresh) {
      indexedVotes(
        queryClient.getQueryCache().get(queryHash)?.state.data,
        indexed
      );
    }
    fresh.clear();
    // The viewer's votes a fresh list shows at their amount are read.
    kept = stored.filter(
      (vote) =>
        walletKey(vote.wallet) !== walletKey(viewer) ||
        indexed.get(vote.dropId) !== vote.amount
    );
    if (kept.length !== stored.length) {
      writeKept(kept);
    }
    const records = followedInBlock();
    applyPendingVotes(queryClient, pendingVotes(records, kept, nowMs, viewer));
    setVoteStages(voteStagesOf(records, kept, nowMs, viewer));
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
  const stopMoves = subscribeInBlock((record) => {
    if (
      record.phase === "final" &&
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.amount !== null
    ) {
      // Every tab hears the move: each adds it once, by transaction.
      const nowMs = Date.now();
      const stored = readKept(nowMs, kept);
      if (!stored.some((vote) => vote.txId === record.txId)) {
        kept = [
          ...stored,
          {
            txId: record.txId,
            dropId: record.scope,
            amount: record.amount,
            seenAt: record.seenAt,
            until: nowMs + KEPT_MS,
            wallet: record.wallet,
          },
        ];
        writeKept(kept);
      }
      queue();
    }
  });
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
    stopChanges();
    stopCache();
    clearTimeout(expiry);
    setVoteStages(new Map());
  };
}
