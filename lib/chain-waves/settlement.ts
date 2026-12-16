import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";

/**
 * A decision's due result on the 6529 Network, as SETTLEMENT_REQUEST
 * counts it. Once a counted decision's next result time passes, the chain
 * counts that result only when someone asks, in as many requests as its
 * entries need: each scores at most so many entries, and the one that
 * scores the last closes the count. Until then the chain refuses a pause,
 * a resume or a disqualification (RESULT_PENDING), and still takes the
 * fee. Any wallet can ask: the request names no identity, and nobody
 * picks a score, a winner or a place.
 */

/** Where a decision's next result stands, as the gateway's settlement route reads it at the head. */
export interface ChainSettlement {
  readonly decisionId: Hex;
  /** A RANK decision with result times, the only kind that counts. */
  readonly counted: boolean;
  /**
   * Its next result is waiting to be counted: its time has passed, or the
   * decision was archived while one was waiting.
   */
  readonly due: boolean;
  /** The result the next request counts, from 0. */
  readonly occurrence: number;
  /** When that result was due (ms). */
  readonly resultTime: number;
  /** The entries in the running, each of which the count scores. */
  readonly activeEntries: number;
  /** Entries already scored by a count under way; 0 before it starts. */
  readonly scored: number;
  /**
   * The most entries one request can score at the head's rules; null when
   * the gateway can't say.
   */
  readonly perRequest: number | null;
}

const HEAD = { at: "head" } as const;
const CHAIN_ID = /^0x[0-9a-f]{64}$/;
const UINT16_MAX = 0xffff;
const UINT32_MAX = 0xffff_ffff;

const OTHER_OBJECT =
  "The 6529 Network gateway answered for a different object. Nothing was signed.";
const UNREADABLE =
  "The 6529 Network gateway's answer about this result couldn't be read. Nothing was signed.";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isWhole = (value: unknown, max: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= max;

const unreadable = (): never => {
  throw new ChainOperationError("draft_mismatch", UNREADABLE);
};

/** The count under way's scored entries: its Result's `next`, or 0. */
function scoredOf(count: unknown): number {
  if (count === null || count === undefined) {
    return 0;
  }
  if (!isRecord(count)) {
    return unreadable();
  }
  const next = count["next"];
  return isWhole(next, UINT32_MAX) ? next : unreadable();
}

/**
 * The settlement route's answer for `decisionId`, checked field by field.
 * An answer for another decision is refused, so a gateway can't point the
 * count at another object.
 */
function settlementOf(decisionId: Hex, answer: unknown): ChainSettlement {
  if (!isRecord(answer)) {
    return unreadable();
  }
  const id = answer["decisionId"];
  if (typeof id !== "string" || id.toLowerCase() !== decisionId) {
    throw new ChainOperationError("draft_mismatch", OTHER_OBJECT);
  }
  const {
    counted,
    due,
    occurrence,
    resultTime,
    activeEntries,
    maxEntriesPerRequest,
  } = answer;
  if (
    typeof counted !== "boolean" ||
    typeof due !== "boolean" ||
    !isWhole(occurrence, UINT32_MAX) ||
    !isWhole(resultTime, Number.MAX_SAFE_INTEGER) ||
    !isWhole(activeEntries, UINT32_MAX)
  ) {
    return unreadable();
  }
  let perRequest: number | null = null;
  if (maxEntriesPerRequest !== null && maxEntriesPerRequest !== undefined) {
    if (
      !isWhole(maxEntriesPerRequest, UINT16_MAX) ||
      maxEntriesPerRequest < 1
    ) {
      return unreadable();
    }
    perRequest = maxEntriesPerRequest;
  }
  return {
    decisionId,
    counted,
    due,
    occurrence,
    resultTime,
    activeEntries,
    scored: scoredOf(answer["count"]),
    perRequest,
  };
}

/**
 * The decision's next result at the head (`GET
 * /v1/decisions/{id}/settlement`), or null when the decision isn't on the
 * 6529 Network.
 */
export async function readSettlement(
  decisionId: Hex,
  signal?: AbortSignal
): Promise<ChainSettlement | null> {
  const id = decisionId.toLowerCase() as Hex;
  if (!CHAIN_ID.test(id)) {
    throw new RangeError("decisionId is not a chain id");
  }
  const answer = await chainGatewayGet<unknown>(
    `/v1/decisions/${id}/settlement`,
    { signal, query: HEAD, nullOn404: true }
  );
  return answer === null ? null : settlementOf(id, answer);
}

/** The entries still to score in the result's count. */
export const entriesLeft = (settlement: ChainSettlement): number =>
  Math.max(settlement.activeEntries - settlement.scored, 0);

/**
 * How many entries a request scores: those left, up to the most one
 * request can score, and at least 1 (the chain takes 1 to its active-entry
 * limit). Asking no more than are left keeps the fee to what the count
 * needs; a count with none left closes on its first request. Where the
 * gateway can't say the most, 1, as its own draft does.
 */
export function entriesToCount(settlement: ChainSettlement): number {
  const most = settlement.perRequest ?? 1;
  return Math.max(Math.min(most, entriesLeft(settlement)), 1);
}

/**
 * Whether the result needs more than one request from here: more entries
 * are left than one request scores.
 */
export const needsMoreThanOne = (settlement: ChainSettlement): boolean =>
  entriesLeft(settlement) > entriesToCount(settlement);
