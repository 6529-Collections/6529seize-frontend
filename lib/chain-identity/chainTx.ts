import type { ChainDraft, ChainTxStatus } from "./gateway";

/**
 * In a final block, by its status or the node's `final` beside a status
 * that says a block holds it with its result OK.
 */
export const isFinalStatus = (status: ChainTxStatus): boolean =>
  status.status === "final" ||
  (status.status === "in_block" && status.final === true);

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null;

/**
 * The draft's expiresAt (ms), or null when its header gives none. It is
 * read after the wallet signs too, so a level that isn't there gives null,
 * never a throw.
 */
export function draftExpiresAt(draft: ChainDraft): number | null {
  const typedData: unknown = (
    draft as { readonly typedData?: unknown } | undefined
  )?.typedData;
  const message = isRecord(typedData) ? typedData["message"] : undefined;
  const header = isRecord(message) ? message["header"] : undefined;
  const value = isRecord(header) ? header["expiresAt"] : undefined;
  const ms =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}
