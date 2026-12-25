import { keccak256, stringToBytes, type Hex } from "viem";

import type { DecisionCreateBody } from "@/lib/chain/codec/ops";

import { DAY_MS, DERIVED } from "./design-vectors";

export const ZERO32: Hex = `0x${"00".repeat(32)}`;
export const kc = (text: string): Hex => keccak256(stringToBytes(text));
export const groupNone = { groupId: ZERO32, version: 0 };

export const MAX_VOTE_ABS = 2n ** 53n - 1n;

/** Main Stage's live template as P40 §8.7 describes it, in P61 1.16's DecisionConfig. */
export const decisionBody: DecisionCreateBody = {
  waveId: kc("example wave"),
  expectedVersion: 1,
  submitGroup: groupNone,
  voteGroup: groupNone,
  metadataCid: "0x",
  decision: {
    kind: 1,
    creditSource: 1,
    creditParam: ZERO32,
    creditor: ZERO32,
    creditScope: 1,
    creditMode: 1,
    minVote: -MAX_VOTE_ABS,
    maxVote: MAX_VOTE_ABS,
    perEntryCap: 0n,
    participationStart: 0n,
    participationEnd: 0n,
    votingStart: 0n,
    votingEnd: 0n,
    firstResult: DERIVED.decisionTimeMs,
    gaps: [2n * DAY_MS, 2n * DAY_MS, 3n * DAY_MS],
    rolling: true,
    scheduleEnd: 0n,
    timeLock: DAY_MS,
    winnersPerResult: 1,
    maxEntriesPerAuthor: 3,
    outcomeTemplateHash: ZERO32,
    ballots: 1,
    threshold: 0n,
    holdMs: 0n,
    maxWinners: 0,
  },
};
