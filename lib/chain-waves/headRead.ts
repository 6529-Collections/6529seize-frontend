import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { isChainId, legacyObjectId, LegacyObjectKind } from "./ids";

/**
 * A decision's leaderboard as the 6529 Network's head has it, read from the
 * chain gateway, and the figures it gives each 6529.io drop it names. The
 * reads are timed by headBoard.ts, kept by headKeep.ts and put on the lists
 * by headCache.ts.
 *
 * Loaded with headBoard.ts, through its import(): don't import this module
 * statically from page code, or it joins the page's first load.
 */

/** The most rows a read asks for: the gateway's largest page. */
export const ROWS_MAX = 500;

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
