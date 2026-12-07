import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { entryGateway } from "./entryGateway";
import { setHeadInBlock, setHeadRankedWaves } from "./headMarks";
import { subscribeVoteStages, voteStageOf } from "./heldWrites";
import { chainIdOf, isChainId, legacyObjectId, LegacyObjectKind } from "./ids";
import { withViewerVote } from "./optimistic";

/**
 * Everyone's votes on a wave that moved to the 6529 Network, as the chain's
 * head has them. 6529.io's lists come from its index, which reads only
 * final blocks, some 20 to 25 blocks (10 to 13 minutes) behind the head;
 * while such a wave is on screen, each of its open decisions' leaderboards
 * is read at the head every 15 seconds, and its figures are put on every
 * cached copy of the drops it names: the total, the score the decision
 * ranks by, and the rank. A leaderboard in rank order is put in the head's
 * order. A read that fails changes nothing; the next one tries again.
 */

const POLL_MS = 15_000;
/** The most rows a read asks for: the gateway's largest page. */
const ROWS_MAX = 500;
/** The fewest: most decisions have fewer entries, so a read takes them all. */
const ROWS_MIN = 100;
/** Rows past the loaded leaderboard, for drops moving in from below it. */
const ROWS_MARGIN = 50;
/**
 * The 6529 Network's slot. A block takes at least one, and finality trails
 * the head by a set depth, so it passes a height no sooner than one slot per
 * block of the depth it was read at.
 */
const SLOT_MS = 30_000;
/**
 * The longest a read's figures are put back over lists that refetch from
 * the index. Within that, only until finality could have passed the read's
 * height: an older read never covers a list that may be newer.
 */
const KEEP_MS = 5 * 60 * 1000;
/** How long a wave's open decisions are taken as read. */
const DECISIONS_KEPT_MS = 5 * 60 * 1000;

const lower = (value: string): string => value.toLowerCase();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A head leaderboard's row as this page uses it. */
export interface HeadRow {
  readonly entryId: Hex;
  readonly legacyId: string | null;
  readonly rank: number;
  readonly score: string;
  readonly total: string;
  /** The block the entry's total last rose in. */
  readonly lastIncrease: { readonly height: number } | null;
}

/** A decision's leaderboard at the head, with the heights it was read at. */
export interface HeadBoard {
  readonly rows: readonly HeadRow[];
  readonly height: number;
  readonly finalizedHeight: number;
  /** The state root it was read at: two reads at one height can differ. */
  readonly root: string | null;
  /** Its score weighs votes by time (a time lock): it projects otherwise. */
  readonly weighted: boolean;
}

/** What the head says of one drop. */
export interface HeadFigures {
  readonly rank: number;
  /** What the decision ranks by: 6529.io's `rating`. */
  readonly score: number;
  /** Every vote counted now: 6529.io's `realtime_rating`. */
  readonly total: number;
  /**
   * Its total last rose in a block not final yet. The gateway names only
   * the block of the last rise, so a fall is never marked.
   */
  readonly inBlock: boolean;
  /** The head height the figures were read at. */
  readonly height: number;
  /** Its decision weighs votes by time. */
  readonly weighted: boolean;
}

const isHeight = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const isAmount = (value: unknown): value is string =>
  typeof value === "string" && /^-?\d+$/.test(value);

function rowOf(value: unknown): HeadRow | null {
  if (!isRecord(value)) {
    return null;
  }
  const { entryId, legacyId, rank, score, total, lastIncrease } = value;
  if (
    typeof entryId !== "string" ||
    !isChainId(entryId) ||
    (legacyId !== null && typeof legacyId !== "string") ||
    typeof rank !== "number" ||
    !Number.isSafeInteger(rank) ||
    rank < 1 ||
    !isAmount(score) ||
    !isAmount(total)
  ) {
    return null;
  }
  const height = isRecord(lastIncrease) ? lastIncrease["height"] : undefined;
  return {
    entryId: lower(entryId) as Hex,
    legacyId,
    rank,
    score,
    total,
    lastIncrease: isHeight(height) ? { height } : null,
  };
}

/**
 * The decision's leaderboard at the head, or null when the answer isn't
 * one: it must name the decision asked for and the heights it was read at.
 */
export async function readHeadBoard(
  decisionId: Hex,
  signal?: AbortSignal,
  limit: number = ROWS_MAX
): Promise<HeadBoard | null> {
  const answer = await chainGatewayGet<unknown>(
    `/v1/decisions/${lower(decisionId)}/leaderboard`,
    { signal, query: { at: "head", limit }, bare: true }
  );
  const data = isRecord(answer) ? answer["data"] : undefined;
  const read = isRecord(answer) ? answer["read"] : undefined;
  if (
    !isRecord(data) ||
    !isRecord(read) ||
    typeof data["decisionId"] !== "string" ||
    lower(data["decisionId"]) !== lower(decisionId) ||
    !Array.isArray(data["rows"]) ||
    !isHeight(read["height"]) ||
    !isHeight(read["finalizedHeight"])
  ) {
    return null;
  }
  const rows: HeadRow[] = [];
  for (const value of data["rows"]) {
    const row = rowOf(value);
    if (row !== null) {
      rows.push(row);
    }
  }
  const timeLock = data["timeLock"];
  return {
    rows,
    height: read["height"],
    finalizedHeight: read["finalizedHeight"],
    root: typeof read["root"] === "string" ? read["root"] : null,
    // A board that doesn't say is taken as weighted: its projection stays.
    weighted: typeof timeLock !== "number" || timeLock > 0,
  };
}

const verified = new Map<string, boolean>();
/** Rows whose mapping is kept: far above any decision's entries. */
const VERIFIED_KEPT = 4096;

/**
 * The 6529.io drop a row is: the imported drop its `legacyId` names, when
 * the entry's id derives from it (ids.ts: the site computes the mapping and
 * doesn't take the gateway's word for it); else the entry made on the
 * chain, which 6529.io lists under its chain id. Null for a row whose
 * legacy id doesn't derive its entry id.
 */
export function dropIdOfRow(row: HeadRow): string | null {
  if (row.legacyId === null) {
    return row.entryId;
  }
  const key = `${row.legacyId}:${row.entryId}`;
  let same = verified.get(key);
  if (same === undefined) {
    try {
      same =
        lower(legacyObjectId(row.legacyId, LegacyObjectKind.ENTRY)) ===
        row.entryId;
    } catch {
      same = false;
    }
    if (verified.size >= VERIFIED_KEPT) {
      verified.clear();
    }
    verified.set(key, same);
  }
  return same ? lower(row.legacyId) : null;
}

const countOf = (value: string): number | null => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

/**
 * The head's figures by drop id. Rows are only put on drops 6529.io
 * already lists: an entry it doesn't list yet (made on the chain, its block
 * not final, or the index not past it) adds no drop, though its rank still
 * counts, so the drops below it show their head rank. Its drop appears
 * when the lists next refetch after the index reads it.
 */
export function headFiguresOf(board: HeadBoard): Map<string, HeadFigures> {
  const figures = new Map<string, HeadFigures>();
  for (const row of board.rows) {
    const dropId = dropIdOfRow(row);
    const score = countOf(row.score);
    const total = countOf(row.total);
    if (dropId === null || score === null || total === null) {
      continue;
    }
    figures.set(dropId, {
      rank: row.rank,
      score,
      total,
      inBlock:
        row.lastIncrease !== null &&
        row.lastIncrease.height > board.finalizedHeight,
      height: board.height,
      weighted: board.weighted,
    });
  }
  return figures;
}

/**
 * The viewer's own newest vote on a drop that the vote overlay
 * (voteOverlay.ts) keeps over the lists, and whether the head read holds
 * it; null when it keeps none there.
 */
interface ViewerVote {
  readonly amount: number;
  readonly included: boolean;
}

/**
 * The viewer's vote the overlay keeps on `dropId`, and whether a head read
 * at `height` holds it. The overlay's stage is the viewer's newest vote on
 * the drop (its wallet's, by when it was seen: heldWrites.ts
 * voteStagesOf), with the block it is in; the read holds it when that block
 * is at or below the read. One waiting for a block, or without a block,
 * isn't held. An older vote of the same amount in a lower block doesn't
 * count: the read may hold a newer one in between.
 */
export function viewerVoteAt(
  dropId: string,
  height: number
): ViewerVote | null {
  const stage = voteStageOf(dropId);
  if (stage === null) {
    return null;
  }
  const block = stage.height;
  return {
    amount: stage.amount,
    included:
      stage.stage !== "waiting" &&
      block !== undefined &&
      block > 0 &&
      block <= height,
  };
}

/**
 * One cached copy of a drop with the head's figures, from its own fields;
 * the same object when they are already there. The head counts every vote
 * in its blocks, the viewer's too, so the viewer's vote the overlay keeps is
 * put on the copy with them and the overlay has nothing left to add. While
 * the head doesn't hold that vote yet (waiting for a block, or in a later
 * one), the copy is left as the overlay keeps it.
 */
function withHead(
  copy: Record<string, unknown>,
  head: HeadFigures,
  vote: ViewerVote | null
): Record<string, unknown> {
  if (
    typeof copy["rating"] !== "number" ||
    typeof copy["realtime_rating"] !== "number" ||
    (vote !== null && !vote.included)
  ) {
    return copy;
  }
  let base = copy;
  const context = copy["context_profile_context"];
  if (
    vote !== null &&
    isRecord(context) &&
    context["rating"] !== vote.amount &&
    typeof copy["raters_count"] === "number"
  ) {
    base = withViewerVote(
      copy as unknown as ApiDrop,
      vote.amount
    ) as unknown as Record<string, unknown>;
  }
  // Without a time lock the decision's projection is its score; with one,
  // 6529.io's projection from the index stays until the index reads on.
  const prediction = head.weighted ? base["rating_prediction"] : head.score;
  const rank = "rank" in base ? head.rank : undefined;
  if (
    base === copy &&
    copy["rating"] === head.score &&
    copy["realtime_rating"] === head.total &&
    copy["rating_prediction"] === prediction &&
    (rank === undefined || copy["rank"] === rank)
  ) {
    return copy;
  }
  return {
    ...base,
    rating: head.score,
    realtime_rating: head.total,
    rating_prediction: prediction,
    ...(rank === undefined ? {} : { rank }),
  };
}

type VoteOf = (dropId: string, height: number) => ViewerVote | null;

/** The cached data with the head's figures on each copy they name. */
function withHeadFigures(
  value: unknown,
  figures: ReadonlyMap<string, HeadFigures>,
  voteOf: VoteOf
): unknown {
  if (Array.isArray(value)) {
    const next = value.map((item) => withHeadFigures(item, figures, voteOf));
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (!isRecord(value)) {
    return value;
  }
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    next[key] = withHeadFigures(item, figures, voteOf);
    changed ||= next[key] !== item;
  }
  const own = changed ? next : value;
  const id = own["id"];
  const head = typeof id === "string" ? figures.get(lower(id)) : undefined;
  return head === undefined
    ? own
    : withHead(own, head, voteOf(id as string, head.height));
}

const rankKey = (drop: unknown): number => {
  const rank = isRecord(drop) ? drop["rank"] : undefined;
  return typeof rank === "number" ? rank : Number.POSITIVE_INFINITY;
};

// Array sort is stable: drops of one rank (or none) keep their order.
const byRank = (drops: readonly unknown[]): unknown[] =>
  [...drops].sort((a, b) => {
    const [first, second] = [rankKey(a), rankKey(b)];
    return first === second ? 0 : first - second;
  });

const dropsOf = (page: unknown): unknown[] =>
  (page as { readonly drops: unknown[] }).drops;

/**
 * A leaderboard's cached pages, each put in rank order on its own; the same
 * object when already in order. No drop moves to another page: paging on
 * drops a page from one end of the list's window, and a drop moved into it
 * would go with it and not come back when the page is read again. The
 * list's view orders its loaded pages as one (hooks/useWaveDropsLeaderboard.ts).
 */
export function inRankOrder(data: unknown): unknown {
  if (!isRecord(data) || !Array.isArray(data["pages"])) {
    return data;
  }
  const pages = data["pages"] as unknown[];
  if (!pages.every((page) => isRecord(page) && Array.isArray(page["drops"]))) {
    return data;
  }
  const next = pages.map((page) => byRank(dropsOf(page)));
  if (
    next.every((drops, index) =>
      drops.every((drop, at) => drop === dropsOf(pages[index])[at])
    )
  ) {
    return data;
  }
  return {
    ...data,
    pages: pages.map((page, index) => ({
      ...(page as object),
      drops: next[index],
    })),
  };
}

/** Whether a leaderboard query lists one of `waveIds`' drops in rank order. */
const isRankBoardOf = (
  queryKey: readonly unknown[],
  waveIds: ReadonlySet<string>
): boolean => {
  const params = queryKey[1];
  return (
    queryKey[0] === QueryKey.DROPS_LEADERBOARD &&
    isRecord(params) &&
    typeof params["waveId"] === "string" &&
    waveIds.has(params["waveId"]) &&
    params["sort"] === WaveDropsLeaderboardSort.RANK
  );
};

/**
 * Puts the head's figures on every cached copy of the drops they name, each
 * from its own fields, and orders the rank leaderboards of `rankWaves` (the
 * waves whose one open decision the figures are) by the head's ranks.
 * Returns how many queries changed.
 */
export function applyHeadFigures(
  queryClient: QueryClient,
  figures: ReadonlyMap<string, HeadFigures>,
  rankWaves: ReadonlySet<string>,
  voteOf: VoteOf = viewerVoteAt
): number {
  if (figures.size === 0) {
    return 0;
  }
  let changed = 0;
  for (const key of CACHED_DROP_QUERY_KEYS) {
    for (const [queryKey, data] of queryClient.getQueriesData({
      queryKey: [key],
    })) {
      let next = withHeadFigures(data, figures, voteOf);
      if (isRankBoardOf(queryKey, rankWaves)) {
        next = inRankOrder(next);
      }
      // Only a query whose data moves is written: a write tells the
      // query's listeners, this page's overlays among them.
      if (next !== data) {
        queryClient.setQueryData(queryKey, next);
        changed += 1;
      }
    }
  }
  return changed;
}

/** A view following a decision: its cache, and its wave when it's the one. */
interface Follower {
  readonly client: QueryClient;
  readonly waveId: string;
  /** The wave's only open decision: its list's order is this one's. */
  readonly ranks: boolean;
}

/** The last read a poll keeps, and when a read last confirmed it. */
interface Kept {
  readonly figures: ReadonlyMap<string, HeadFigures>;
  readonly height: number;
  readonly root: string | null;
  /** Finality as the latest read at this height saw it. */
  readonly finalizedHeight: number;
  readonly checkedAt: number;
}

interface Poll {
  readonly decisionId: Hex;
  readonly followers: Set<Follower>;
  kept: Kept | null;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  reading: AbortController | undefined;
}

const polls = new Map<string, Poll>();
const cacheStops = new Map<QueryClient, { count: number; stop: () => void }>();
let stopStages: (() => void) | undefined;
let stagesQueued = false;

/**
 * Puts the reads back when the viewer's vote moves (into a block, or on to
 * final): a read the vote is now held by needn't wait for the next height.
 */
function onVoteStages(): void {
  if (stagesQueued) {
    return;
  }
  stagesQueued = true;
  setTimeout(() => {
    stagesQueued = false;
    applyPolls();
    publishHead();
  }, 0);
}

const isVisible = (): boolean =>
  typeof document === "undefined" || document.visibilityState === "visible";

/**
 * The read a poll may still put on the lists: until finality could have
 * passed its height (one slot per block it trailed by, from the last read
 * that saw it), and never past KEEP_MS.
 */
function freshKept(poll: Poll, nowMs: number): Kept | null {
  const kept = poll.kept;
  if (kept === null) {
    return null;
  }
  const lagMs = Math.max(0, kept.height - kept.finalizedHeight) * SLOT_MS;
  return nowMs - kept.checkedAt < Math.min(KEEP_MS, lagMs) ? kept : null;
}

/**
 * What the fresh reads tell the lists (headMarks.ts): the drops marked as
 * in a block, not final yet (those whose figures the head gives, not one
 * kept off them for the viewer's vote the read doesn't hold yet); and the
 * waves whose rank list takes the head's order, those followed with their
 * one open decision, the same waves whose cached pages are ordered.
 */
function publishHead(): void {
  const nowMs = Date.now();
  const marked = new Set<string>();
  const ranked = new Set<string>();
  for (const poll of polls.values()) {
    const kept = freshKept(poll, nowMs);
    if (kept !== null) {
      markInBlock(kept, marked);
      for (const follower of poll.followers) {
        if (follower.ranks) {
          ranked.add(follower.waveId);
        }
      }
    }
  }
  setHeadInBlock(marked);
  setHeadRankedWaves(ranked);
}

/** Adds the drops a kept read marks as in a block, not final yet. */
function markInBlock(kept: Kept, marked: Set<string>): void {
  for (const [dropId, head] of kept.figures) {
    if (head.inBlock && viewerVoteAt(dropId, head.height)?.included !== false) {
      marked.add(dropId);
    }
  }
}

/**
 * Puts each fresh read (`only`'s, when given) on `client`'s cache, or on
 * every follower's without one.
 */
function applyPolls(client?: QueryClient, only?: Poll): void {
  const nowMs = Date.now();
  for (const poll of only === undefined ? polls.values() : [only]) {
    const kept = freshKept(poll, nowMs);
    if (kept === null) {
      continue;
    }
    const clients = new Map<QueryClient, Set<string>>();
    for (const follower of poll.followers) {
      if (client !== undefined && follower.client !== client) {
        continue;
      }
      const waves = clients.get(follower.client) ?? new Set<string>();
      if (follower.ranks) {
        waves.add(follower.waveId);
      }
      clients.set(follower.client, waves);
    }
    for (const [each, waves] of clients) {
      applyHeadFigures(each, kept.figures, waves);
    }
  }
}

const loadedDrops = (data: unknown): number =>
  isRecord(data) && Array.isArray(data["pages"])
    ? (data["pages"] as unknown[]).reduce<number>(
        (count, page) =>
          count +
          (isRecord(page) && Array.isArray(page["drops"])
            ? page["drops"].length
            : 0),
        0
      )
    : 0;

/**
 * The rows a poll's read asks for: its waves' loaded leaderboard drops and
 * a margin, in steps of 50, from ROWS_MIN to ROWS_MAX. A drop ranked past
 * them keeps the index's figures.
 */
function rowsFor(poll: Poll): number {
  let loaded = 0;
  for (const { client, waveId } of poll.followers) {
    for (const [, data] of client.getQueriesData({
      queryKey: [QueryKey.DROPS_LEADERBOARD, { waveId }],
    })) {
      loaded = Math.max(loaded, loadedDrops(data));
    }
  }
  const rows = Math.ceil((loaded + ROWS_MARGIN) / 50) * 50;
  return Math.min(ROWS_MAX, Math.max(ROWS_MIN, rows));
}

function schedule(poll: Poll): void {
  if (
    poll.timer !== undefined ||
    poll.reading !== undefined ||
    poll.followers.size === 0 ||
    !isVisible()
  ) {
    return;
  }
  // One read per decision per interval, however often the tab comes back.
  const wait = Math.max(0, poll.startedAt + POLL_MS - Date.now());
  poll.timer = setTimeout(() => {
    poll.timer = undefined;
    void readPoll(poll);
  }, wait);
}

async function readPoll(poll: Poll): Promise<void> {
  if (!isVisible() || poll.followers.size === 0) {
    return;
  }
  const reading = new AbortController();
  poll.reading = reading;
  poll.startedAt = Date.now();
  try {
    const board = await readHeadBoard(
      poll.decisionId,
      reading.signal,
      rowsFor(poll)
    );
    if (board !== null && polls.get(poll.decisionId) === poll) {
      keepRead(poll, board);
    }
  } catch {
    // Kept as shown; the next read tries again. No notice: nobody asked.
  } finally {
    poll.reading = undefined;
    // A read too old to put back marks nothing either.
    publishHead();
    schedule(poll);
  }
}

/**
 * Keeps a read and puts it on the lists. A read below the one kept (a
 * gateway node behind the last) is ignored while the kept one is fresh. One
 * at the same height and root changes no figure: only finality, and with it
 * the marks and how long the read is kept, moves on.
 */
function keepRead(poll: Poll, board: HeadBoard): void {
  const nowMs = Date.now();
  const kept = freshKept(poll, nowMs);
  if (kept !== null && board.height < kept.height) {
    return;
  }
  const figures = headFiguresOf(board);
  // Without a root, two reads at one height can't be told apart.
  const same =
    kept !== null &&
    board.height === kept.height &&
    board.root !== null &&
    board.root === kept.root;
  poll.kept = {
    figures,
    height: board.height,
    root: board.root,
    finalizedHeight: board.finalizedHeight,
    checkedAt: nowMs,
  };
  if (!same) {
    applyPolls(undefined, poll);
  }
}

function onVisibility(): void {
  for (const poll of polls.values()) {
    if (isVisible()) {
      schedule(poll);
    } else if (poll.timer !== undefined) {
      clearTimeout(poll.timer);
      poll.timer = undefined;
    }
  }
}

/**
 * Puts the reads back over `client`'s drops whenever they load: a list
 * refetched from the index would otherwise show its older figures until
 * the next read.
 */
function watchCache(client: QueryClient): () => void {
  const known = cacheStops.get(client);
  if (known !== undefined) {
    known.count += 1;
  } else {
    let queued = false;
    const stop = client.getQueryCache().subscribe((event) => {
      const key = (event.query.queryKey as readonly unknown[])[0];
      if (
        event.type === "updated" &&
        event.action.type === "success" &&
        (CACHED_DROP_QUERY_KEYS as readonly unknown[]).includes(key) &&
        !queued
      ) {
        queued = true;
        setTimeout(() => {
          queued = false;
          applyPolls(client);
          // The viewer's vote may have moved with the lists.
          publishHead();
        }, 0);
      }
    });
    cacheStops.set(client, { count: 1, stop });
  }
  return () => {
    const entry = cacheStops.get(client);
    if (entry !== undefined && --entry.count === 0) {
      entry.stop();
      cacheStops.delete(client);
    }
  };
}

/**
 * Follows a decision's leaderboard at the head for `follower`: one read
 * every 15 seconds per decision while the page is visible, shared by
 * every view that follows it. Returns the stop; the last stop ends the
 * reads.
 */
export function followDecisionHead(
  decisionId: Hex,
  follower: Follower
): () => void {
  const id = lower(decisionId);
  let poll = polls.get(id);
  if (poll === undefined) {
    poll = {
      decisionId: id as Hex,
      followers: new Set(),
      kept: null,
      startedAt: 0,
      timer: undefined,
      reading: undefined,
    };
    polls.set(id, poll);
    if (polls.size === 1) {
      stopStages = subscribeVoteStages(onVoteStages);
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibility);
      }
    }
  }
  const own = { ...follower };
  poll.followers.add(own);
  const stopCache = watchCache(follower.client);
  applyPolls(follower.client, poll);
  publishHead();
  schedule(poll);
  const followed = poll;
  let stopped = false;
  return () => {
    if (stopped) {
      return;
    }
    stopped = true;
    stopCache();
    followed.followers.delete(own);
    if (followed.followers.size > 0) {
      publishHead();
      return;
    }
    clearTimeout(followed.timer);
    followed.reading?.abort();
    polls.delete(id);
    if (polls.size === 0) {
      stopStages?.();
      stopStages = undefined;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    }
    publishHead();
  };
}

const openDecisions = new Map<
  string,
  { readonly at: number; readonly ids: Promise<readonly Hex[]> }
>();

/** The wave's open (published) decisions on the 6529 Network. */
function openDecisionsOf(chainWaveId: Hex): Promise<readonly Hex[]> {
  const nowMs = Date.now();
  const known = openDecisions.get(chainWaveId);
  if (known !== undefined && nowMs - known.at < DECISIONS_KEPT_MS) {
    return known.ids;
  }
  const ids = entryGateway
    .getWaveDecisions(chainWaveId)
    .then((decisions) =>
      decisions
        .filter(
          (decision) =>
            decision.status === "published" &&
            lower(decision.waveId) === chainWaveId
        )
        .map((decision) => lower(decision.decisionId) as Hex)
    );
  openDecisions.set(chainWaveId, { at: nowMs, ids });
  // A failed read isn't kept: the next try reads again.
  ids.catch(() => {
    if (openDecisions.get(chainWaveId)?.ids === ids) {
      openDecisions.delete(chainWaveId);
    }
  });
  return ids;
}

/**
 * Follows the open decisions of 6529.io's wave `waveId` at the head, for
 * `client`'s cached drops: its chain id is the one 6529.io's API names
 * (`chainWaveId`), else the one its UUID derives. Its decisions are read
 * again every few minutes, for one that opens or closes meanwhile; a wave
 * with no open decision reads no leaderboard. Returns the stop.
 */
export function followWaveHead(
  client: QueryClient,
  waveId: string,
  chainWaveId: string | null
): () => void {
  const chainId =
    chainWaveId !== null && isChainId(chainWaveId)
      ? (lower(chainWaveId) as Hex)
      : chainIdOf(waveId, LegacyObjectKind.WAVE);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let followed = new Map<string, () => void>();
  const follow = (ids: readonly Hex[]) => {
    const ranks = ids.length === 1;
    const next = new Map<string, () => void>();
    for (const decisionId of ids) {
      const key = `${decisionId}:${ranks}`;
      next.set(
        key,
        followed.get(key) ??
          followDecisionHead(decisionId, { client, waveId, ranks })
      );
    }
    // The new follows start first, so a read both share is kept.
    for (const [key, stop] of followed) {
      if (!next.has(key)) {
        stop();
      }
    }
    followed = next;
  };
  const start = () => {
    timer = undefined;
    if (stopped || chainId === null) {
      return;
    }
    if (!isVisible()) {
      timer = setTimeout(start, POLL_MS);
      return;
    }
    openDecisionsOf(chainId)
      .then((ids) => {
        if (!stopped) {
          follow(ids);
          timer = setTimeout(start, DECISIONS_KEPT_MS);
        }
      })
      .catch(() => {
        if (!stopped) {
          timer = setTimeout(start, POLL_MS);
        }
      });
  };
  start();
  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const stop of followed.values()) {
      stop();
    }
    followed = new Map();
  };
}
