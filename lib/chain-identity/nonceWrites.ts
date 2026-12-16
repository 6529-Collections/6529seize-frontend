import type { Hex } from "viem";
import { chainGateway, type ChainDraftRequest } from "./gateway";
import {
  forgetSent,
  keepSentFrom,
  rememberSent,
  sentIn,
  takenAfter,
} from "./nonceRecord";
import { inNonceTurn } from "./nonceTurn";

/**
 * What a write needs of this browser's own nonces: the nonce its draft asks
 * for (`nextNonce`), the record of the writes it sent (nonceRecord.ts) and
 * the turns its writes take (nonceTurn.ts). operation.ts loads this file
 * with the first write, so the pages that only read don't carry it.
 */

export { inNonceTurn, keepSentFrom, rememberSent, takenAfter };

/**
 * How long after the gateway took a write a read can still miss it: the
 * read can reach a backend the write hasn't reached yet.
 */
const SEEN_WITHIN_MS = 5_000;

/**
 * Waits `ms`, and throws when `signal` stops the wait. It is operation.ts's
 * wait, so a draft stopped here ends as one stopped in any other wait does.
 */
type Pause = (ms: number, signal?: AbortSignal) => Promise<void>;

/** Where the gateway has a sent transaction. */
type Whereabouts = "block" | "held" | "gone";

/**
 * Whether a block holds the transaction (with any result), the pool holds
 * it, or the gateway knows it nowhere. A 404 is read once more before it
 * counts, since the next read can reach another backend. A read that fails
 * says nothing, so the transaction counts as held.
 */
async function whereabouts(
  txId: Hex,
  signal?: AbortSignal
): Promise<Whereabouts> {
  try {
    for (let read = 0; read < 2; read += 1) {
      const status = await chainGateway.getTx(txId, signal);
      if (status !== null) {
        return status.status === "pending" ? "held" : "block";
      }
    }
    return "gone";
  } catch {
    return "held";
  }
}

/**
 * `whereabouts` for a write this browser sent. When the gateway took it
 * less than 5 s ago and the reads find it nowhere, it waits until those 5 s
 * are over and reads it again, a 404 twice as above. Those reads decide.
 * The wait is 5 s at most, also when the clock moved back since the write.
 */
async function sentWhereabouts(
  sent: { readonly txId: Hex; readonly sentAt: number | null },
  pause: Pause,
  signal?: AbortSignal
): Promise<Whereabouts> {
  const where = await whereabouts(sent.txId, signal);
  const wait =
    sent.sentAt === null ? 0 : sent.sentAt + SEEN_WITHIN_MS - Date.now();
  if (where !== "gone" || wait <= 0) {
    return where;
  }
  await pause(Math.min(wait, SEEN_WITHIN_MS), signal);
  return whereabouts(sent.txId, signal);
}

/**
 * The nonce to ask for in the request's namespace, from what this browser
 * sent there (nonceRecord.ts), or null to let the gateway pick.
 * - The newest sent transaction is read first. Once a block holds it, the
 *   draft takes the nonce after it, and the older ones are dropped.
 * - While it is held, the older ones are read in turn, down to one a block
 *   holds. The lowest nonce the gateway knows nowhere is a gap the later
 *   ones wait behind: the draft takes that nonce and fills it.
 * - With no gap, the draft takes the nonce after the highest.
 * - When the gateway knows none of them, the record is dropped and the
 *   gateway picks.
 * A write the gateway took less than 5 s ago is read again when those 5 s
 * are over before it counts as gone (`sentWhereabouts`).
 */
export async function nextNonce(
  request: ChainDraftRequest,
  pause: Pause,
  signal?: AbortSignal
): Promise<bigint | null> {
  const sent = sentIn(request);
  const highest = sent[0];
  if (highest === undefined) {
    return null;
  }
  let gap: bigint | null = null;
  let known = false;
  for (const entry of sent) {
    const where = await sentWhereabouts(entry, pause, signal);
    if (where === "gone") {
      gap = entry.nonce;
      continue;
    }
    known = true;
    if (where === "block") {
      keepSentFrom(request, entry.nonce);
      break;
    }
  }
  if (!known) {
    forgetSent(request);
    return null;
  }
  return gap ?? highest.nonce + 1n;
}
