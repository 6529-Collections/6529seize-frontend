import type { QueryClient } from "@tanstack/react-query";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import {
  pendingVotes,
  setVoteStages,
  voteStagesOf,
  walletKey,
  type RecentVote,
} from "./heldWrites";
import type { HeadVote } from "./headVotes";
import type { InBlockRecord } from "./inBlock";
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
 * 6529.io sends shows it. The viewer's votes at the head of the 6529
 * Network are read too when a moved wave's drops load, so a vote cast in
 * another browser or on another device shows before the index has it.
 */

/** How often one wave's head votes are read again as its lists load. */
const HEAD_READ_MS = 30 * 1000;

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
  /** The block that set it, to weigh it against a head read. */
  readonly height?: number | undefined;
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
  (value["wallet"] === null || typeof value["wallet"] === "string") &&
  (value["height"] === undefined || typeof value["height"] === "number");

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
 * The drops in `value` whose wave moved to the 6529 Network, by wave id.
 */
function movedWaveDrops(value: unknown, out: Map<string, Set<string>>): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      movedWaveDrops(item, out);
    }
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  for (const item of Object.values(value)) {
    movedWaveDrops(item, out);
  }
  const id = value["id"];
  const wave = value["wave"];
  if (
    typeof id === "string" &&
    isRecord(wave) &&
    typeof wave["id"] === "string" &&
    waveMoveSignal(wave) === true
  ) {
    const drops = out.get(wave["id"]) ?? new Set<string>();
    drops.add(id);
    out.set(wave["id"], drops);
  }
}

/**
 * The newest block height of the viewer's own votes this browser holds, by
 * drop: followed ones not refused, and kept ones that say their height.
 */
function ownVersions(
  records: readonly InBlockRecord[],
  kept: readonly KeptVote[],
  viewer: string
): Map<string, number> {
  const mine = walletKey(viewer);
  const versions = new Map<string, number>();
  const put = (dropId: string, height: number) => {
    versions.set(dropId, Math.max(versions.get(dropId) ?? 0, height));
  };
  for (const record of records) {
    if (
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.resultName === null &&
      record.wallet === mine
    ) {
      put(record.scope, record.height);
    }
  }
  for (const vote of kept) {
    if (vote.height !== undefined && walletKey(vote.wallet) === mine) {
      put(vote.dropId, vote.height);
    }
  }
  return versions;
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
  // The viewer's votes at the head, by drop, and when each wave was read.
  const head = new Map<string, HeadVote>();
  const headReadAt = new Map<string, number>();
  const headReading = new Set<string>();
  let stopped = false;
  let queued = false;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const queue = () => {
    if (!queued) {
      queued = true;
      setTimeout(run, 0);
    }
  };
  // Reads a wave's head votes, at most once per HEAD_READ_MS; a read that
  // fails keeps what was read before. The reader loads with the first read.
  const readWave = (waveId: string, dropIds: readonly string[]) => {
    const nowMs = Date.now();
    const last = headReadAt.get(waveId);
    if (
      headReading.has(waveId) ||
      (last !== undefined && nowMs - last < HEAD_READ_MS)
    ) {
      return;
    }
    headReading.add(waveId);
    headReadAt.set(waveId, nowMs);
    import("./headVotes")
      .then(({ readHeadVotes }) => readHeadVotes(viewer, dropIds))
      .then((votes) => {
        if (stopped) {
          return;
        }
        for (const dropId of dropIds) {
          const vote = votes.get(dropId);
          if (vote === undefined) {
            head.delete(dropId);
          } else {
            head.set(dropId, vote);
          }
        }
        queue();
      })
      .catch(() => undefined)
      .finally(() => {
        headReading.delete(waveId);
      });
  };
  const readHead = (data: readonly unknown[]) => {
    const waves = new Map<string, Set<string>>();
    for (const item of data) {
      movedWaveDrops(item, waves);
    }
    for (const [waveId, dropIds] of waves) {
      readWave(waveId, [...dropIds]);
    }
  };
  const run = () => {
    queued = false;
    const nowMs = Date.now();
    const stored = readKept(nowMs, kept);
    const indexed = new Map<string, number>();
    const fetched: unknown[] = [];
    for (const queryHash of fresh) {
      const data = queryClient.getQueryCache().get(queryHash)?.state.data;
      fetched.push(data);
      indexedVotes(data, indexed);
    }
    fresh.clear();
    readHead(fetched);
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
    const votes = pendingVotes(records, kept, nowMs, viewer);
    // A head vote stands where this browser holds none, or only older ones.
    const own = ownVersions(records, kept, viewer);
    for (const [dropId, vote] of head) {
      const mine = own.get(dropId);
      if (!votes.has(dropId) || (mine !== undefined && vote.version > mine)) {
        votes.set(dropId, vote.amount);
      }
    }
    applyPendingVotes(queryClient, votes);
    setVoteStages(voteStagesOf(records, kept, nowMs, viewer));
    // A final vote's detail goes when it is no longer kept.
    clearTimeout(expiry);
    if (kept.length > 0) {
      const next = Math.min(...kept.map((vote) => vote.until));
      expiry = setTimeout(run, Math.max(0, next - nowMs));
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
            height: record.height,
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
  // The drops already loaded when the page starts.
  readHead(
    CACHED_DROP_QUERY_KEYS.flatMap((key) =>
      queryClient.getQueriesData({ queryKey: [key] }).map(([, data]) => data)
    )
  );
  queue();
  return () => {
    stopped = true;
    stopMoves();
    stopChanges();
    stopCache();
    clearTimeout(expiry);
    setVoteStages(new Map());
  };
}
