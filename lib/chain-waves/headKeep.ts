import { headFiguresOf, type HeadBoard, type HeadFigures } from "./headRead";

/**
 * How long a head read is put back over the lists, and which read takes
 * the place of the one kept (headBoard.ts keeps one per decision).
 *
 * Loaded with headBoard.ts, through its import(): don't import this module
 * statically from page code, or it joins the page's first load.
 */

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

/** The last read a poll keeps, and when a read last confirmed it. */
export interface Kept {
  readonly figures: ReadonlyMap<string, HeadFigures>;
  readonly height: number;
  readonly root: string | null;
  /** Finality as the latest read at this height saw it. */
  readonly finalizedHeight: number;
  readonly checkedAt: number;
}

/**
 * The read a poll may still put on the lists: until finality could have
 * passed its height (one slot per block it trailed by, from the last read
 * that saw it), and never past KEEP_MS.
 */
export function freshKept(kept: Kept | null, nowMs: number): Kept | null {
  if (kept === null) {
    return null;
  }
  const lagMs = Math.max(0, kept.height - kept.finalizedHeight) * SLOT_MS;
  return nowMs - kept.checkedAt < Math.min(KEEP_MS, lagMs) ? kept : null;
}

/**
 * The read kept after `board`, and whether its figures moved; null when
 * `board` is ignored. A read below the one kept (a gateway node behind the
 * last) is ignored while the kept one is fresh. One at the same height and
 * root changes no figure: only finality, and with it the marks and how long
 * the read is kept, moves on.
 */
export function keptAfter(
  kept: Kept | null,
  board: HeadBoard,
  nowMs: number
): { readonly kept: Kept; readonly moved: boolean } | null {
  const fresh = freshKept(kept, nowMs);
  if (fresh !== null && board.height < fresh.height) {
    return null;
  }
  const figures = headFiguresOf(board);
  // Without a root, two reads at one height can't be told apart.
  const same =
    fresh !== null &&
    board.height === fresh.height &&
    board.root !== null &&
    board.root === fresh.root;
  return {
    kept: {
      figures,
      height: board.height,
      root: board.root,
      finalizedHeight: board.finalizedHeight,
      checkedAt: nowMs,
    },
    moved: !same,
  };
}
