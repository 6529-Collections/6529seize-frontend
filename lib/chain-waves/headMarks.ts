/**
 * What the head reads this page follows (headBoard.ts) tell the lists: the
 * drops whose total last rose in a block that isn't final yet, whose totals
 * show the stage on hover and focus; and the waves whose rank list takes
 * its order from the head, those followed with one open decision.
 */

let marked: ReadonlySet<string> = new Set();
let ranked: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

const isSame = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((id) => b.has(id));

const tell = (): void => {
  for (const listener of [...listeners]) {
    listener();
  }
};

/** Sets the marked drops; the totals that show them hear the change. */
export function setHeadInBlock(next: ReadonlySet<string>): void {
  if (!isSame(next, marked)) {
    marked = next;
    tell();
  }
}

/** Sets the waves ordered by the head; their lists hear the change. */
export function setHeadRankedWaves(next: ReadonlySet<string>): void {
  if (!isSame(next, ranked)) {
    ranked = next;
    tell();
  }
}

/** Hears the marked drops or the ordered waves change; returns the stop. */
export function subscribeHead(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Whether the drop's total last rose in a block not final yet. Marks are
 * kept by lowercase id, as the head reads name drops.
 */
export const isHeadInBlock = (dropId: string): boolean =>
  marked.size > 0 && marked.has(dropId.toLowerCase());

/**
 * Whether 6529.io's wave `waveId` takes its rank list's order from the
 * chain's head now: it moved, its one open decision is read at the head,
 * and the read is fresh.
 */
export const isHeadRankedWave = (waveId: string): boolean => ranked.has(waveId);
