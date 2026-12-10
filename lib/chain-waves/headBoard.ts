import type { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import { entryGateway } from "./entryGateway";
import { applyHeadFigures, viewerVoteAt } from "./headCache";
import { freshKept, keptAfter, type Kept } from "./headKeep";
import { setHeadInBlock, setHeadRankedWaves } from "./headMarks";
import { readHeadBoard, ROWS_MAX, type HeadBoard } from "./headRead";
import { subscribeVoteStages } from "./heldWrites";
import { chainIdOf, isChainId, LegacyObjectKind } from "./ids";

/**
 * Everyone's votes on a wave that moved to the 6529 Network, as the chain's
 * head has them. 6529.io's lists come from its index, which reads only
 * final blocks, some 20 to 25 blocks (10 to 13 minutes) behind the head;
 * while such a wave is on screen, each of its open decisions' leaderboards
 * is read at the head every 15 seconds, and its figures are put on every
 * cached copy of the drops it names: the total, the score the decision
 * ranks by, and the rank. A leaderboard in rank order is put in the head's
 * order. A read that fails changes nothing; the next one tries again.
 *
 * Here the waves are followed and the reads timed; headRead.ts reads a
 * leaderboard, headKeep.ts says how long a read is kept, and headCache.ts
 * puts it on the lists.
 */

const POLL_MS = 15_000;
/**
 * The fewest rows a read asks for (the most is ROWS_MAX, the gateway's
 * largest page): most decisions have fewer entries, so a read takes them all.
 */
const ROWS_MIN = 100;
/** Rows past the loaded leaderboard, for drops moving in from below it. */
const ROWS_MARGIN = 50;
/** How long a wave's open decisions are taken as read. */
const DECISIONS_KEPT_MS = 5 * 60 * 1000;

const lower = (value: string): string => value.toLowerCase();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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
    const kept = freshKept(poll.kept, nowMs);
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
    const kept = freshKept(poll.kept, nowMs);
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
 * Keeps a read (headKeep.ts) and puts it on the lists when its figures
 * moved.
 */
function keepRead(poll: Poll, board: HeadBoard): void {
  const next = keptAfter(poll.kept, board, Date.now());
  if (next === null) {
    return;
  }
  poll.kept = next.kept;
  if (next.moved) {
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
