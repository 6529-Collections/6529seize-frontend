import { freshKept, keptAfter, type Kept } from "@/lib/chain-waves/headKeep";
import type { HeadBoard } from "@/lib/chain-waves/headRead";

const MINUTE = 60 * 1000;

/** A read with no rows: these rules look only at its heights and root. */
const board = (
  height: number,
  root: string | null,
  finalizedHeight = height - 2
): HeadBoard => ({ rows: [], height, finalizedHeight, root, weighted: false });

/** A kept read, last confirmed at time 0. */
const kept = (
  height: number,
  root: string | null,
  finalizedHeight: number
): Kept => ({
  figures: new Map(),
  height,
  root,
  finalizedHeight,
  checkedAt: 0,
});

// Two blocks ahead of finality: finality could pass it after two 30-second
// slots, so it is kept for one minute.
const TWO_AHEAD = kept(110, "0xaa", 108);
const FRESH = MINUTE - 1;
const STALE = MINUTE;

describe("how long a head read is put back over the lists", () => {
  it("keeps a read until finality could have passed it", () => {
    expect(freshKept(TWO_AHEAD, FRESH)).toBe(TWO_AHEAD);
    expect(freshKept(TWO_AHEAD, STALE)).toBeNull();
  });

  it("keeps a read far ahead of finality for five minutes at most", () => {
    // Twenty blocks ahead: finality could pass it only after ten minutes.
    const far = kept(120, "0xaa", 100);
    expect(freshKept(far, 5 * MINUTE - 1)).toBe(far);
    expect(freshKept(far, 5 * MINUTE)).toBeNull();
    expect(freshKept(far, 10 * MINUTE - 1)).toBeNull();
  });

  it("keeps nothing before the first read", () => {
    expect(freshKept(null, 0)).toBeNull();
  });
});

describe("which read takes the place of the one kept", () => {
  it("ignores a read below a fresh one", () => {
    expect(keptAfter(TWO_AHEAD, board(108, "0xbb"), FRESH)).toBeNull();
  });

  it("takes a read at a fresh one's height and root without moving the figures", () => {
    expect(keptAfter(TWO_AHEAD, board(110, "0xaa", 109), FRESH)).toEqual({
      kept: {
        figures: new Map(),
        height: 110,
        root: "0xaa",
        finalizedHeight: 109,
        checkedAt: FRESH,
      },
      moved: false,
    });
  });

  it("takes a read below a stale one, and moves the figures", () => {
    expect(keptAfter(TWO_AHEAD, board(108, "0xbb"), STALE)).toEqual({
      kept: {
        figures: new Map(),
        height: 108,
        root: "0xbb",
        finalizedHeight: 106,
        checkedAt: STALE,
      },
      moved: true,
    });
  });

  it("takes a read at a stale one's height and root as a new read", () => {
    expect(keptAfter(TWO_AHEAD, board(110, "0xaa"), STALE)).toEqual({
      kept: {
        figures: new Map(),
        height: 110,
        root: "0xaa",
        finalizedHeight: 108,
        checkedAt: STALE,
      },
      moved: true,
    });
  });

  it("takes the first read", () => {
    expect(keptAfter(null, board(110, "0xaa"), 0)).toMatchObject({
      kept: { height: 110, root: "0xaa", checkedAt: 0 },
      moved: true,
    });
  });
});
