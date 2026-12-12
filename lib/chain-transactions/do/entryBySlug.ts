import { offeredGroups, type TxRow } from "../rows";
import { SIGNED_OPS } from "../signedOps";

import { DO_ENTRIES } from "./entries";
import type { DoEntry } from "./entry";

/**
 * Which /transactions/do screen an address opens. Each entry declares its
 * own slug (entry.ts), and a row of its operation on the Transactions page
 * (rows.ts) opens /transactions/do/{slug}.
 */

/** A screen's address. */
export const doHref = (slug: string): string => `/transactions/do/${slug}`;

/** Every row that opens a screen, for every operation this site signs. */
const SCREEN_ROWS: readonly TxRow[] = offeredGroups(
  new Set(Object.values(SIGNED_OPS).map((op) => op.codec.name)),
  true
)
  .flatMap((group) => group.rows)
  .filter((row) => row.where.kind === "screen");

/** A screen's entry, and the row that opens it, which names it. */
interface DoAt {
  readonly entry: DoEntry;
  readonly row: TxRow;
}

/**
 * The screen /transactions/do/{slug} opens: the entry that declares the
 * slug, with the row of its operation that opens that address. Null for a
 * slug no entry declares, and for one whose row doesn't open it (it says
 * "not yet", or leads elsewhere), so an address shows only a screen the
 * Transactions page offers.
 */
export function entryBySlug(
  slug: string,
  entries: readonly DoEntry[] = DO_ENTRIES,
  rows: readonly TxRow[] = SCREEN_ROWS
): DoAt | null {
  const entry = entries.find((item) => item.slug === slug);
  if (entry === undefined) {
    return null;
  }
  const op = SIGNED_OPS[entry.op].codec.name;
  const href = doHref(slug);
  const row = rows.find(
    (item) =>
      item.op === op && item.where.kind === "screen" && item.where.href === href
  );
  return row === undefined ? null : { entry, row };
}
