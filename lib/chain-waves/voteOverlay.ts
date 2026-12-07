import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { waveMoveSignal } from "@/lib/waves-move/scope";
import {
  pendingVotes,
  setVoteStages,
  voteStagesOf,
  walletKey,
  type RecentVote,
} from "./heldWrites";
import type * as headVotes from "./headVotes";
import { chainIdOf, LegacyObjectKind } from "./ids";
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
 * Network are read too as an open wave's lists load (its leaderboard, a
 * drop's page, its drop list), so a vote cast in another browser or on
 * another device shows at the next read, before the index has it.
 */

/**
 * How often one wave's head votes are read again as its lists load; a list
 * that loads within it gets one more read when it ends.
 */
const HEAD_READ_MS = 30 * 1000;

/** Waves whose head votes are read at once; the others wait their turn. */
const HEAD_READS_AT_ONCE = 2;

/**
 * The lists of an open wave, whose drops get head votes: its leaderboard,
 * a drop's own page and the wave's drop lists. A feed's or a profile's
 * drops, which span many waves, aren't read.
 */
const HEAD_READ_KEYS: readonly unknown[] = [
  QueryKey.DROPS_LEADERBOARD,
  QueryKey.DROP,
  QueryKey.DROPS,
];

/**
 * The longest a final vote is kept when no list shows it: the index reads
 * final blocks about once a minute, so a list has it well within this. A
 * vote only ever cleared by a list at its amount (one changed from another
 * device, or reduced by the chain after a credit change) stays no longer.
 */
const KEPT_MS = 10 * 60 * 1000;

/** The final votes kept, shared by this browser's tabs and kept on reload. */
const KEPT_KEY = "6529.chainWaves.keptVotes.v1";

/**
 * A final vote kept until 6529.io's lists show it: one per wallet and drop,
 * the newest, so an older vote never comes back after a newer one clears.
 */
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
 * The drops in `value` whose wave moved to the 6529 Network, by wave id,
 * each with the viewer's vote the list shows. Chat drops stay on 6529.io,
 * so they are left out.
 */
function movedWaveDrops(
  value: unknown,
  out: Map<string, Map<string, number | undefined>>
): void {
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
    value["drop_type"] !== "CHAT" &&
    isRecord(wave) &&
    typeof wave["id"] === "string" &&
    waveMoveSignal(wave) === true
  ) {
    const drops = out.get(wave["id"]) ?? new Map<string, number | undefined>();
    drops.set(id, dropVote(value)?.rating);
    out.set(wave["id"], drops);
  }
}

/**
 * The newest block height of the viewer's own votes this browser holds, by
 * drop: followed ones a block holds, not refused (one whose block wasn't
 * kept is in none), and kept ones that say their height. A
 * vote kept before kept votes stored their height counts as older than any
 * head read; it goes ten minutes after final at most.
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
      record.phase === "in_block" &&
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

/** A vote shown from a head read. */
interface HeadEntry extends headVotes.HeadVote {
  /** The decision it was read in. */
  readonly decisionId: string;
  /** When it was read (ms): it goes KEPT_MS later at the latest. */
  readonly readAt: number;
  /**
   * Read as no vote where an earlier read of its decision had one: removed
   * (a vote of 0 removes it, and so does a block not kept), shown as 0.
   */
  readonly removed: boolean;
  /**
   * The list the read started from showed this amount too: a fresh list
   * showing another one is newer.
   */
  readonly asListed: boolean;
}

/** A wave's drops a read covers, each with the viewer's vote its list shows. */
type ListedDrops = ReadonlyMap<string, number | undefined>;

/** An entry a read of its decision held a vote on: the drop, the version. */
interface ReadVote {
  readonly dropId: string;
  readonly version: number;
}

/**
 * What the head reads keep: the votes shown by drop, the highest height
 * read per decision, and per decision the entries last read with a vote.
 */
interface HeadState {
  readonly head: Map<string, HeadEntry>;
  readonly heights: Map<string, number>;
  readonly known: Map<string, Map<string, ReadVote>>;
}

/** A read's drops: by entry id, and as their lists show them. */
interface ReadDrops {
  readonly dropOf: ReadonlyMap<string, string>;
  readonly drops: ListedDrops;
}

/** The reads a head read is made of, loaded with the first read. */
type HeadReaders = typeof headVotes;

/**
 * Applies reads of the viewer's votes in a wave's decisions to `head`, by
 * drop. A read stamped below the highest height already read for that
 * decision comes from a node behind and is left out, whatever it holds.
 * Then each vote the read holds is shown, and each entry an earlier read of
 * the decision held a vote on that this one doesn't is shown as removed.
 * `state.known` keeps those entries by decision, however long a head vote
 * lives.
 */
function applyHeadReads(
  state: HeadState,
  reads: readonly headVotes.DecisionRead[],
  drops: ListedDrops,
  nowMs: number
): void {
  const { head, heights, known } = state;
  const dropOf = new Map<string, string>();
  for (const dropId of drops.keys()) {
    const entryId = chainIdOf(dropId, LegacyObjectKind.ENTRY);
    if (entryId !== null) {
      dropOf.set(entryId, dropId);
    }
  }
  for (const read of reads) {
    const highest = heights.get(read.decisionId);
    const behind =
      read.height !== null && highest !== undefined && read.height < highest;
    if (!behind) {
      if (read.height !== null) {
        heights.set(read.decisionId, read.height);
      }
      const entries = known.get(read.decisionId) ?? new Map<string, ReadVote>();
      known.set(read.decisionId, entries);
      applyRemovalsRead(head, entries, read, nowMs);
      applyVotesRead(head, entries, read, { dropOf, drops }, nowMs);
    }
  }
}

/**
 * The votes one read holds. A stamped read (no older than any read of the
 * decision, which applyHeadReads checked) stands over the vote shown when
 * it was read at or after that vote's block: a lower version there is a
 * block not kept. An unstamped read stands only over an older version.
 */
function applyVotesRead(
  head: Map<string, HeadEntry>,
  entries: Map<string, ReadVote>,
  read: headVotes.DecisionRead,
  { dropOf, drops }: ReadDrops,
  nowMs: number
): void {
  for (const [entryId, vote] of read.votes) {
    const dropId = dropOf.get(entryId) ?? entries.get(entryId)?.dropId;
    if (dropId === undefined) {
      continue;
    }
    entries.set(entryId, { dropId, version: vote.version });
    const shown = head.get(dropId);
    const stands =
      shown === undefined ||
      (read.height === null
        ? vote.version >= shown.version
        : read.height >= shown.version);
    if (stands) {
      head.set(dropId, {
        ...vote,
        decisionId: read.decisionId,
        readAt: nowMs,
        removed: false,
        asListed: drops.get(dropId) === vote.amount,
      });
    }
  }
}

/**
 * The entries an earlier read of the decision held a vote on that a
 * stamped read, at or after that vote's block and with the voter's votes
 * listed, holds none of: removed, shown as 0 (a vote of 0 removes the
 * vote, and so does a block not kept). Whether or not a head vote for the
 * drop still lives.
 */
function applyRemovalsRead(
  head: Map<string, HeadEntry>,
  entries: Map<string, ReadVote>,
  read: headVotes.DecisionRead,
  nowMs: number
): void {
  const height = read.height;
  if (height === null || !read.listed) {
    return;
  }
  for (const [entryId, last] of entries) {
    if (!read.votes.has(entryId) && height >= last.version) {
      entries.delete(entryId);
      head.set(last.dropId, {
        amount: 0,
        version: height,
        decisionId: read.decisionId,
        readAt: nowMs,
        removed: true,
        asListed: false,
      });
    }
  }
}

/**
 * Puts the head votes that stand over `votes` (this browser's own, by
 * drop), first dropping each that is no newer than this browser's own vote
 * (`ownSeen`), that a list 6529.io sent shows (`indexed`), that matched
 * the list when read while a fresh list now shows another amount (that
 * list is newer), or that was read KEPT_MS ago. A removal never takes away
 * a vote this browser holds: one not in a block yet is at no head.
 */
function withHeadVotes(
  head: Map<string, HeadEntry>,
  votes: Map<string, number>,
  ownSeen: ReadonlyMap<string, number>,
  indexed: ReadonlyMap<string, number>,
  nowMs: number
): void {
  for (const [dropId, entry] of head) {
    if (
      entry.version <= (ownSeen.get(dropId) ?? -1) ||
      indexed.get(dropId) === entry.amount ||
      (entry.asListed && indexed.has(dropId)) ||
      nowMs - entry.readAt >= KEPT_MS
    ) {
      head.delete(dropId);
    }
  }
  for (const [dropId, entry] of head) {
    if (!(entry.removed && votes.has(dropId))) {
      votes.set(dropId, entry.amount);
    }
  }
}

/**
 * The head reads of `viewer`'s votes in open waves. The identity is read
 * once, each wave's decisions once, and the votes in each decision on each
 * read. A wave is read at most once per HEAD_READ_MS, with one more read
 * when that ends if a list loaded meanwhile, and at most HEAD_READS_AT_ONCE
 * waves at a time. A read that fails keeps what was shown. `changed` hears
 * each read that applied.
 */
function startHeadReads(
  viewer: string,
  head: Map<string, HeadEntry>,
  changed: () => void
) {
  const controller = new AbortController();
  const signal = controller.signal;
  let readers: Promise<HeadReaders> | null = null;
  let principal: Promise<Hex | null> | null = null;
  // Each wave's open decisions, read again KEPT_MS after.
  const decisions = new Map<
    string,
    { readonly at: number; readonly open: Promise<readonly Hex[]> }
  >();
  const heights = new Map<string, number>();
  const known = new Map<string, Map<string, ReadVote>>();
  const readAt = new Map<string, number>();
  const later = new Map<string, Map<string, number | undefined>>();
  const trailing = new Map<string, ReturnType<typeof setTimeout>>();
  const queued: { readonly waveId: string; readonly drops: ListedDrops }[] = [];
  let running = 0;

  const load = (): Promise<HeadReaders> => {
    readers ??= import("./headVotes");
    return readers;
  };
  // A lookup that fails is forgotten, so the next read tries it again.
  const principalOf = (read: HeadReaders): Promise<Hex | null> => {
    principal ??= (async () => {
      try {
        return await read.readPrincipal(viewer, signal);
      } catch (error) {
        principal = null;
        throw error;
      }
    })();
    return principal;
  };
  const decisionsOf = (
    read: HeadReaders,
    waveId: string
  ): Promise<readonly Hex[]> => {
    const nowMs = Date.now();
    const cached = decisions.get(waveId);
    if (cached !== undefined && nowMs - cached.at < KEPT_MS) {
      return cached.open;
    }
    const open = (async () => {
      try {
        return await read.readOpenDecisions(waveId, signal);
      } catch (error) {
        decisions.delete(waveId);
        throw error;
      }
    })();
    decisions.set(waveId, { at: nowMs, open });
    return open;
  };
  const readOne = async (waveId: string, drops: ListedDrops) => {
    const read = await load();
    const voter = await principalOf(read);
    if (voter === null) {
      return;
    }
    const open = await decisionsOf(read, waveId);
    const reads = await Promise.all(
      open.map((decisionId) =>
        read.readDecisionVotes(decisionId, voter, signal)
      )
    );
    if (!signal.aborted) {
      applyHeadReads({ head, heights, known }, reads, drops, Date.now());
      changed();
    }
  };
  const next = () => {
    while (running < HEAD_READS_AT_ONCE) {
      const item = queued.shift();
      if (item === undefined) {
        return;
      }
      const { waveId, drops } = item;
      running += 1;
      readOne(waveId, drops)
        .catch(() => undefined)
        .finally(() => {
          running -= 1;
          next();
        });
    }
  };
  const read = (waveId: string, drops: ListedDrops) => {
    if (signal.aborted) {
      return;
    }
    const nowMs = Date.now();
    const last = readAt.get(waveId);
    if (last !== undefined && nowMs - last < HEAD_READ_MS) {
      // Read again when the window ends, with every drop loaded meanwhile.
      const waiting =
        later.get(waveId) ?? new Map<string, number | undefined>();
      for (const [dropId, listed] of drops) {
        waiting.set(dropId, listed);
      }
      later.set(waveId, waiting);
      if (!trailing.has(waveId)) {
        trailing.set(
          waveId,
          setTimeout(
            () => {
              trailing.delete(waveId);
              const pending = later.get(waveId);
              later.delete(waveId);
              if (pending !== undefined) {
                read(waveId, pending);
              }
            },
            last + HEAD_READ_MS - nowMs
          )
        );
      }
      return;
    }
    readAt.set(waveId, nowMs);
    queued.push({ waveId, drops: new Map(drops) });
    next();
  };
  return {
    /** Reads the open waves' drops in `data`, the lists they came from. */
    readFrom: (data: readonly unknown[]) => {
      const waves = new Map<string, Map<string, number | undefined>>();
      for (const item of data) {
        movedWaveDrops(item, waves);
      }
      for (const [waveId, drops] of waves) {
        read(waveId, drops);
      }
    },
    /** Forgets reads older than a window, so the maps don't grow for good. */
    prune: (nowMs: number) => {
      for (const [waveId, at] of readAt) {
        if (nowMs - at >= HEAD_READ_MS && !trailing.has(waveId)) {
          readAt.delete(waveId);
        }
      }
    },
    stop: () => {
      controller.abort();
      for (const timer of trailing.values()) {
        clearTimeout(timer);
      }
      trailing.clear();
      queued.length = 0;
    },
  };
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
  // The viewer's votes at the head, by drop, newest read first.
  const head = new Map<string, HeadEntry>();
  // The newest of this browser's own votes ever seen on each drop: a head
  // read at or below it is older than what this browser sent.
  const ownSeen = new Map<string, number>();
  let queued = false;
  let expiry: ReturnType<typeof setTimeout> | undefined;
  const queue = () => {
    if (!queued) {
      queued = true;
      setTimeout(run, 0);
    }
  };
  const reads = startHeadReads(viewer, head, queue);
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
  const run = () => {
    queued = false;
    const nowMs = Date.now();
    const stored = readKept(nowMs, kept);
    const indexed = new Map<string, number>();
    const fetched: unknown[] = [];
    const fromOpenWave: unknown[] = [];
    for (const queryHash of fresh) {
      const query = queryClient.getQueryCache().get(queryHash);
      fetched.push(query?.state.data);
      if (HEAD_READ_KEYS.includes(query?.queryKey[0])) {
        fromOpenWave.push(query?.state.data);
      }
    }
    // Fresh lists are read only while a vote is kept or shown from the head.
    const tracking = stored.some(isViewers) || head.size > 0;
    if (tracking) {
      for (const data of fetched) {
        indexedVotes(data, known, indexed);
      }
    }
    fresh.clear();
    reads.readFrom(fromOpenWave);
    reads.prune(nowMs);
    // The viewer's votes a fresh list shows at their amount are read.
    kept = stored.filter(
      (vote) => !isViewers(vote) || indexed.get(vote.dropId) !== vote.amount
    );
    if (kept.length !== stored.length) {
      writeKept(kept);
    }
    const records = followedInBlock();
    const votes = pendingVotes(records, kept, nowMs, viewer);
    for (const [dropId, height] of ownVersions(records, kept, viewer)) {
      ownSeen.set(dropId, Math.max(ownSeen.get(dropId) ?? 0, height));
    }
    withHeadVotes(head, votes, ownSeen, indexed, nowMs);
    applyPendingVotes(queryClient, votes);
    setVoteStages(voteStagesOf(records, kept, nowMs, viewer));
    if (kept.some(isViewers) || head.size > 0) {
      remember();
    }
    // A final vote's detail goes when it is no longer kept.
    clearTimeout(expiry);
    const ends = [
      ...kept.map((vote) => vote.until),
      ...[...head.values()].map((entry) => entry.readAt + KEPT_MS),
    ];
    if (ends.length > 0) {
      expiry = setTimeout(run, Math.max(0, Math.min(...ends) - nowMs));
    }
  };
  const stopMoves = subscribeInBlock((record) => {
    if (
      record.phase === "final" &&
      record.primaryType === "VoteSet" &&
      record.scope !== null &&
      record.amount !== null
    ) {
      // Every tab hears the move: each adds it once, by transaction, in
      // place of an older vote of the wallet on the drop.
      const nowMs = Date.now();
      const stored = readKept(nowMs, kept);
      const sameDrop = (vote: KeptVote) =>
        vote.dropId === record.scope &&
        walletKey(vote.wallet) === walletKey(record.wallet);
      if (
        !stored.some(
          (vote) =>
            vote.txId === record.txId ||
            (sameDrop(vote) && vote.seenAt > record.seenAt)
        )
      ) {
        remember();
        kept = [
          ...stored.filter((vote) => !sameDrop(vote)),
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
  // The open wave's lists already loaded when the page starts.
  reads.readFrom(
    HEAD_READ_KEYS.flatMap((key) =>
      queryClient.getQueriesData({ queryKey: [key] }).map(([, data]) => data)
    )
  );
  queue();
  return () => {
    reads.stop();
    stopMoves();
    stopChanges();
    stopCache();
    clearTimeout(expiry);
    setVoteStages(new Map());
  };
}
