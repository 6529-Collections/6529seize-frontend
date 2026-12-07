import type { ChainDraft, ChainTxStatus } from "./gateway";

/**
 * In a final block, by its status or the node's `final` beside a status
 * that says a block holds it with its result OK.
 */
export const isFinalStatus = (status: ChainTxStatus): boolean =>
  status.status === "final" ||
  (status.status === "in_block" && status.final === true);

/** The draft's expiresAt (ms), or null when its header gives none. */
export function draftExpiresAt(draft: ChainDraft): number | null {
  const header = draft.typedData.message["header"];
  const value =
    typeof header === "object" && header !== null
      ? (header as Readonly<Record<string, unknown>>)["expiresAt"]
      : undefined;
  const ms =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}
