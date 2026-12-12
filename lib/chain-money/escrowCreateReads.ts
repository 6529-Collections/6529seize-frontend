import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { ChainDecision } from "@/lib/chain-waves/gateway";

import { fits, type Funds } from "./funds";

/**
 * What a new escrow needs of the chain's state when a block runs it
 * (chain-exec `handlers/escrow.rs` create, release 0.31.12), which the
 * page reads first: an identity that releases a held payment, a prize's
 * decision and the result time it pays on, and the money put in now.
 */

type EscrowCreateRefusal =
  | "NOT_FOUND"
  | "TARGET_INACTIVE"
  | "INSUFFICIENT_BALANCE";

/**
 * An identity chosen to release a held payment: one person's, active or
 * on hold, since a shared wallet's identity signs no escrow action. Null
 * (no identity read) is refused as the chain refuses it.
 */
export function controllerRefusal(
  identity: Pick<ChainIdentity, "kind" | "status"> | null
): EscrowCreateRefusal | null {
  if (identity === null) {
    return "TARGET_INACTIVE";
  }
  const status = identity.status.toLowerCase();
  return identity.kind.toLowerCase() === "person" &&
    (status === "active" || status === "held")
    ? null
    : "TARGET_INACTIVE";
}

const whole = (value: unknown): number | null => {
  const n =
    typeof value === "string" && /^\d{1,16}$/.test(value)
      ? Number(value)
      : value;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
};

/** The most result times walked, so no schedule stalls the page. */
const MAX_STEPS = 100_000;

/**
 * A decision's result times from `from` on, at most `most`: its first,
 * then each gap in turn, the gaps repeating when it rolls, none after its
 * schedule's end (the validator app's resultTimes in node-ui `escrow.js`).
 * Empty for a decision without result times.
 */
export function resultTimesOf(
  decision: Pick<ChainDecision, "config">,
  from: number,
  most = 8
): number[] {
  const config = decision.config;
  const first = whole(config["firstResult"]);
  if (first === null || first === 0) {
    return [];
  }
  const gaps = (Array.isArray(config["gaps"]) ? config["gaps"] : [])
    .map(whole)
    .filter((gap): gap is number => gap !== null && gap > 0);
  const end = whole(config["scheduleEnd"]) ?? 0;
  const rolling = config["rolling"] === true;
  const times: number[] = [];
  let time = first;
  for (let step = 0; times.length < most && step < MAX_STEPS; step += 1) {
    if (end > 0 && time > end) {
      break;
    }
    if (time >= from) {
      times.push(time);
    }
    if (gaps.length === 0 || (!rolling && step >= gaps.length)) {
      break;
    }
    time += gaps[step % gaps.length] ?? 0;
  }
  return times;
}

/**
 * A prize on `decision` paying at `resultTime`: the decision must be on
 * the chain (NOT_FOUND), published, a ranked vote with result times, and
 * not yet past that time (TARGET_INACTIVE). The time must also be one of
 * its result times, or no count ever pays it; the chain doesn't check
 * that, so the page offers only those.
 */
export function prizeDecisionRefusal(
  decision: ChainDecision | null,
  resultTime: number
): EscrowCreateRefusal | null {
  if (decision === null) {
    return "NOT_FOUND";
  }
  const next = decision.nextResultTime;
  const first = whole(decision.config["firstResult"]) ?? 0;
  return decision.status === "published" &&
    decision.kind === "rank" &&
    first > 0 &&
    next !== undefined &&
    next <= resultTime
    ? null
    : "TARGET_INACTIVE";
}

/**
 * The money put in now must be in the funder's wallet once the fee is
 * taken: signed for the wallet itself, the fee comes from that wallet too.
 */
export const fundingRefusal = (
  initialAmount: bigint,
  funds: Funds
): EscrowCreateRefusal | null =>
  fits(initialAmount, funds) ? null : "INSUFFICIENT_BALANCE";
