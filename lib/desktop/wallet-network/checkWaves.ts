/**
 * Body rules of the operations on waves and decisions: votes, poll
 * answers, entries and settling a decision's due result.
 */

import { networkSettleLane as settleLane } from "./rules";
import {
  address,
  cid,
  fail,
  int64,
  isZeroWord,
  uint,
  word,
  type BodyResult,
  type Json,
  type NetworkHeader,
} from "./checkValues";

export function voteSet(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const entry = word(body["entryId"]);
  const amount = int64(body["amount"]);
  uint(body["priorVoteVersion"], 64);
  const scope = uint(body["budgetScope"], 8);
  if (
    uint(body["expectedConfigVersion"], 32) < 1n ||
    (scope !== 1n && scope !== 2n)
  ) {
    return fail();
  }
  return {
    title: "VoteSet",
    summary: { amount: amount.toString(), entry, decision },
  };
}

const MAX_POLL_OPTIONS = 32;

export function pollBallotSet(body: Json): BodyResult {
  const poll = word(body["pollId"]);
  const selection = uint(body["selection"], 32);
  uint(body["priorVersion"], 32);
  const wallet = address(body["wallet"]);
  if (selection === 0n) return fail();
  const options: number[] = [];
  for (let option = 0; option < MAX_POLL_OPTIONS; option += 1) {
    if ((selection >> BigInt(option)) & 1n) options.push(option + 1);
  }
  return {
    title: "PollBallotSet",
    summary: { poll, options: options.join(", "), wallet },
  };
}

export function submissionCreate(body: Json): BodyResult {
  const decision = word(body["decisionId"]);
  const manifest = word(body["manifestHash"]);
  cid(body["contentCid"]);
  if (uint(body["expectedConfigVersion"], 32) < 1n || isZeroWord(manifest)) {
    return fail();
  }
  return { title: "SubmissionCreate", summary: { decision } };
}

export function submissionWithdraw(body: Json): BodyResult {
  const entry = word(body["entryId"]);
  if (uint(body["expectedVersion"], 32) < 1n) return fail();
  return { title: "SubmissionWithdraw", summary: { entry } };
}

/**
 * SETTLEMENT_REQUEST (0x0609): counts at most `maxEntries` entries of a
 * decision's due result `occurrence` (counted from 0). The decision is not
 * zero and at least one entry is counted (the chain's step 6), and the
 * request signs on the decision's settle lane, so two settles of one
 * decision never take each other's nonce and none takes the money lane or
 * a safety lane.
 */
export function settlementRequest(
  body: Json,
  header: NetworkHeader
): BodyResult {
  const decision = word(body["decisionId"]);
  const occurrence = uint(body["occurrence"], 32);
  const entries = uint(body["maxEntries"], 16);
  if (
    isZeroWord(decision) ||
    entries < 1n ||
    header.nonceLane !== BigInt(settleLane(decision))
  ) {
    return fail();
  }
  // `result` numbers the decision's results from 1 for the sentence; the
  // signed `occurrence` (from 0) is listed with every signed field.
  return {
    title: entries === 1n ? "SettlementRequest.one" : "SettlementRequest",
    summary: {
      decision,
      result: (occurrence + 1n).toString(),
      entries: entries.toString(),
    },
  };
}
