import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { entryGateway } from "./entryGateway";
import { setHeadInBlock } from "./headMarks";
import { voteStageOf } from "./heldWrites";
import { chainIdOf, isChainId, legacyObjectId, LegacyObjectKind } from "./ids";
import { followedInBlock } from "./inBlockWatch";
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
const ROWS = 500;
/**
 * How long a read's figures are put back over the lists after they refetch:
 * well inside the index's lag, so an older read never covers a newer list.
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
  /** Its total last rose in a block not final yet. */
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
  signal?: AbortSignal
): Promise<HeadBoard | null> {
  const answer = await chainGatewayGet<unknown>(
    `/v1/decisions/${lower(decisionId)}/leaderboard`,
    { signal, query: { at: "head", limit: ROWS }, bare: true }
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
    // A board that doesn't say is taken as weighted: its projection stays.
    weighted: typeof timeLock !== "number" || timeLock > 0,
  };
}

const verified = new Map<string, boolean>();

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
 * at `height` holds it: a final vote always; one in a block when that block
 * is at or below the read; one waiting for a block never.
 */
export function viewerVoteAt(
  dropId: string,
  height: number
): ViewerVote | null {
  const stage = voteStageOf(dropId);
  if (stage === null) {
    return null;
  }
  if (stage.stage === "final") {
    return { amount: stage.amount, included: true };
  }
  if (stage.stage === "waiting") {
    return { amount: stage.amount, included: false };
  }
  const included = followedInBlock().some(
    (record) =>
      record.primaryType === "VoteSet" &&
      record.scope === dropId &&
      record.amount === stage.amount &&
      record.resultName === null &&
      (record.phase === "in_block" || record.phase === "final") &&
      record.height > 0 &&
      record.height <= height
  );
  return { amount: stage.amount, included };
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

/**
 * A leaderboard's loaded pages put in rank order, each page keeping its
 * size; the same object when already in order. Only the loaded window is
 * ordered: a drop ranked past it stays at its end until the list pages on.
 */
export function inRankOrder(data: unknown): unknown {
  if (!isRecord(data) || !Array.isArray(data["pages"])) {
    return data;
  }
  const pages = data["pages"] as unknown[];
  if (!pages.every((page) => isRecord(page) && Array.isArray(page["drops"]))) {
    return data;
  }
  const drops = pages.flatMap(
    (page) => (page as { readonly drops: unknown[] }).drops
  );
  // Array sort is stable: drops of one rank (or none) keep their order.
  const sorted = [...drops].sort((a, b) => {
    const [first, second] = [rankKey(a), rankKey(b)];
    return first === second ? 0 : first - second;
  });
  if (sorted.every((drop, index) => drop === drops[index])) {
    return data;
  }
  let offset = 0;
  return {
    ...data,
    pages: pages.map((page) => {
      const size = (page as { readonly drops: unknown[] }).drops.length;
      const next = {
        ...(page as object),
        drops: sorted.slice(offset, offset + size),
      };
      offset += size;
      return next;
    }),
  };
}

/** Whether a leaderboard query lists `waveId`'s drops in rank order. */
const isRankBoardOf = (
  queryKey: readonly unknown[],
  waveIds: ReadonlySet<string>
) => {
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

interface Poll {
  readonly decisionId: Hex;
  readonly followers: Set<Follower>;
  figures: ReadonlyMap<string, HeadFigures> | null;
  readAt: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  reading: AbortController | undefined;
}

const polls = new Map<string, Poll>();
const cacheStops = new Map<QueryClient, { count: number; stop: () => void }>();

const isVisible = (): boolean =>
  typeof document === "undefined" || document.visibilityState === "visible";

const isFresh = (poll: Poll, nowMs: number): boolean =>
  poll.figures !== null && nowMs - poll.readAt < KEEP_MS;

/** The drops every fresh read marks as in a block, not final yet. */
function publishMarks(): void {
  const nowMs = Date.now();
  const marked = new Set<string>();
  for (const poll of polls.values()) {
    if (poll.figures !== null && isFresh(poll, nowMs)) {
      for (const [dropId, head] of poll.figures) {
        if (head.inBlock) {
          marked.add(dropId);
        }
      }
    }
  }
  setHeadInBlock(marked);
}

/**
 * Puts each fresh read (`only`'s, when given) on `client`'s cache, or on
 * every follower's without one.
 */
function applyPolls(client?: QueryClient, only?: Poll): void {
  const nowMs = Date.now();
  for (const poll of only === undefined ? polls.values() : [only]) {
    if (poll.figures === null || !isFresh(poll, nowMs)) {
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
      applyHeadFigures(each, poll.figures, waves);
    }
  }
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
    const board = await readHeadBoard(poll.decisionId, reading.signal);
    if (board !== null && polls.get(poll.decisionId) === poll) {
      poll.figures = headFiguresOf(board);
      poll.readAt = Date.now();
      applyPolls(undefined, poll);
    }
  } catch {
    // Kept as shown; the next read tries again. No notice: nobody asked.
  } finally {
    poll.reading = undefined;
    // A read too old to put back marks nothing either.
    publishMarks();
    schedule(poll);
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
      figures: null,
      readAt: 0,
      startedAt: 0,
      timer: undefined,
      reading: undefined,
    };
    polls.set(id, poll);
    if (polls.size === 1 && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
  }
  const own = { ...follower };
  poll.followers.add(own);
  const stopCache = watchCache(follower.client);
  if (isFresh(poll, Date.now())) {
    applyPolls(follower.client, poll);
  }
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
      return;
    }
    clearTimeout(followed.timer);
    followed.reading?.abort();
    polls.delete(id);
    if (polls.size === 0 && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility);
    }
    publishMarks();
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
