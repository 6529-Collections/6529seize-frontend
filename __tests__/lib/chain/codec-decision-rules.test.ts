/**
 * @jest-environment node
 */
import { ChainResultCode } from "@/lib/chain/codec/errors";
import { DECISION_CREATE } from "@/lib/chain/codec/ops";
import { checkBodyRules } from "@/lib/chain/codec/rules";

import {
  decisionBody,
  kc,
  MAX_VOTE_ABS,
  ZERO32,
} from "./fixtures/decision-create";
import { DAY_MS, E1, NOT_BEFORE_MS } from "./fixtures/design-vectors";

describe("P40 schema rules", () => {
  const ctx = { principal: E1.principalId, headerNotBefore: NOT_BEFORE_MS };

  /**
   * P61 1.16's DecisionConfig rules: each row a body patch and the refusal, or
   * null. The refusals run in the chain's field order, then APPROVE's, then
   * the bodies it takes; every rule has at least one row.
   */
  const item = (field: number, configField: number) =>
    ((field << 16) | configField) >>> 0;
  const { BAD_ENUM, FIELD_BOUND, FIELD_RULE } = ChainResultCode;
  const refused = (code: number, field: number, configField: number) => ({
    code,
    detail: item(field, configField),
  });
  const approve = {
    kind: 2,
    threshold: 5n,
    firstResult: 0n,
    gaps: [] as bigint[],
    rolling: false,
    timeLock: 0n,
    winnersPerResult: 1,
    maxWinners: 3,
  };
  it.each([
    ["kind 3 is not a kind", { kind: 3 }, refused(BAD_ENUM, 6, 1)],
    ["TDH + xTDH credit", { creditSource: 3 }, refused(BAD_ENUM, 6, 2)],
    [
      "TDH with a category",
      { creditParam: kc("example category") },
      refused(FIELD_RULE, 6, 3),
    ],
    [
      "REP for no category",
      { creditSource: 4, creditParam: ZERO32 },
      refused(FIELD_RULE, 6, 3),
    ],
    [
      "REP for every category",
      { creditSource: 4, creditParam: `0x${"ff".repeat(32)}` },
      refused(FIELD_RULE, 6, 3),
    ],
    [
      "a creditor on TDH",
      { creditor: kc("example creditor") },
      refused(FIELD_RULE, 6, 4),
    ],
    ["credit scope 3", { creditScope: 3 }, refused(BAD_ENUM, 6, 5)],
    ["credit mode 2", { creditMode: 2 }, refused(BAD_ENUM, 6, 6)],
    ["a minVote above 0", { minVote: 1n }, refused(FIELD_BOUND, 6, 7)],
    ["a maxVote of 0", { maxVote: 0n }, refused(FIELD_BOUND, 6, 8)],
    [
      "a perEntryCap above MAX_VOTE_ABS",
      { perEntryCap: MAX_VOTE_ABS + 1n },
      refused(FIELD_BOUND, 6, 9),
    ],
    [
      "participation that ends before it starts",
      { participationStart: 2n * DAY_MS, participationEnd: DAY_MS },
      refused(FIELD_RULE, 6, 11),
    ],
    [
      "voting that ends before it starts",
      { votingStart: 2n * DAY_MS, votingEnd: DAY_MS },
      refused(FIELD_RULE, 6, 13),
    ],
    [
      "no result time with gaps",
      { firstResult: 0n },
      refused(FIELD_RULE, 6, 14),
    ],
    [
      "a gap below an hour",
      { gaps: [DAY_MS, 59n * 60_000n] },
      refused(FIELD_BOUND, 6, 15),
    ],
    [
      "a gap 1 ms below an hour",
      { gaps: [3_599_999n] },
      refused(FIELD_BOUND, 6, 15),
    ],
    [
      "a gap above 200 years",
      { gaps: [6_307_200_000_001n] },
      refused(FIELD_BOUND, 6, 15),
    ],
    ["a rolling series with no gap", { gaps: [] }, refused(FIELD_RULE, 6, 15)],
    [
      "a series that ends at its first result",
      { scheduleEnd: decisionBody.decision.firstResult },
      refused(FIELD_RULE, 6, 17),
    ],
    [
      "a RANK time lock over 30 days",
      { timeLock: 30n * DAY_MS + 1n },
      refused(FIELD_BOUND, 6, 18),
    ],
    [
      "17 winners a result",
      { winnersPerResult: 17 },
      refused(FIELD_BOUND, 6, 19),
    ],
    [
      "no entries per author",
      { maxEntriesPerAuthor: 0 },
      refused(FIELD_BOUND, 6, 20),
    ],
    // The wire's u8 can't carry 256, but the rule reads the typed body.
    [
      "256 entries per author",
      { maxEntriesPerAuthor: 256 },
      refused(FIELD_BOUND, 6, 20),
    ],
    ["secret ballots", { ballots: 2 }, refused(BAD_ENUM, 6, 22)],
    ["a threshold on RANK", { threshold: 1n }, refused(FIELD_RULE, 6, 23)],
    ["a hold", { holdMs: 1n }, refused(FIELD_RULE, 6, 24)],
    ["maxWinners on RANK", { maxWinners: 1 }, refused(FIELD_RULE, 6, 25)],
    [
      "APPROVE with no threshold",
      { ...approve, threshold: 0n },
      refused(FIELD_RULE, 6, 23),
    ],
    [
      "APPROVE with a result time",
      { ...approve, firstResult: DAY_MS },
      refused(FIELD_RULE, 6, 14),
    ],
    [
      "APPROVE with a time lock",
      { ...approve, timeLock: 1n },
      refused(FIELD_RULE, 6, 18),
    ],
    [
      "APPROVE with two winners a result",
      { ...approve, winnersPerResult: 2 },
      refused(FIELD_RULE, 6, 19),
    ],
    ["a gap of exactly an hour", { gaps: [3_600_000n] }, null],
    ["a ten-year gap", { gaps: [3_650n * DAY_MS] }, null],
    ["a gap of exactly 200 years", { gaps: [6_307_200_000_000n] }, null],
    ["one entry per author", { maxEntriesPerAuthor: 1 }, null],
    ["255 entries per author", { maxEntriesPerAuthor: 255 }, null],
    ["16 winners a result", { winnersPerResult: 16 }, null],
    ["a RANK time lock of 30 days", { timeLock: 2_592_000_000n }, null],
    [
      "RANK with no result time",
      { gaps: [], rolling: false, firstResult: 0n },
      null,
    ],
    ["APPROVE", approve, null],
  ] as const)("DECISION_CREATE: %s", (_name, patch, expected) => {
    const body = {
      ...decisionBody,
      decision: { ...decisionBody.decision, ...patch },
    };
    const problem = checkBodyRules(DECISION_CREATE, body, ctx);
    expect(
      problem === null ? null : { code: problem.code, detail: problem.detail }
    ).toEqual(expected);
  });

  it("DECISION_CREATE: a zero waveId", () => {
    const problem = checkBodyRules(
      DECISION_CREATE,
      { ...decisionBody, waveId: ZERO32 },
      ctx
    );
    expect({ code: problem?.code, detail: problem?.detail }).toEqual(
      refused(FIELD_RULE, 1, 0)
    );
  });
});
