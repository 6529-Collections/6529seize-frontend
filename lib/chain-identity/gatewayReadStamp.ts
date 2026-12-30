/**
 * The node's heights when it answered, from the stamp on every answer: its
 * head, and its finalized block with that block's time. Null when the
 * answer carried none.
 */
export interface ChainAnswerHeights {
  readonly headHeight: number | null;
  readonly finalizedHeight: number | null;
  readonly finalizedTime: number | null;
}

export interface ChainReadStamp {
  readonly at?: string;
  readonly headHeight?: number;
  readonly finalizedHeight?: number;
  readonly time?: number;
}

export const count = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

export const heightsOf = (
  read: ChainReadStamp | undefined
): ChainAnswerHeights => ({
  headHeight: count(read?.headHeight),
  finalizedHeight: count(read?.finalizedHeight),
  // A read at the finalized side stamps that block's time.
  finalizedTime: read?.at === "finalized" ? count(read.time) : null,
});
