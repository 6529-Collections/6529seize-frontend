import type { QueryClient } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { CACHED_DROP_QUERY_KEYS } from "@/components/react-query-wrapper/utils/updateAttachmentInCachedDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import type { HeadFigures } from "./headRead";
import { voteStageOf } from "./heldWrites";
import { withViewerVote } from "./optimistic";

/**
 * Puts the head's figures (headRead.ts) on 6529.io's cached drops, each
 * copy from its own fields and with the viewer's own vote, and puts the
 * rank leaderboards in the head's order.
 *
 * Loaded with headBoard.ts, through its import(): don't import this module
 * statically from page code, or it joins the page's first load.
 */

const lower = (value: string): string => value.toLowerCase();

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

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
