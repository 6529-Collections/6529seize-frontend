/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import {
  controllerRefusal,
  fundingRefusal,
  prizeDecisionRefusal,
  resultTimesOf,
} from "@/lib/chain-money/escrowCreateReads";
import { refusalKey } from "@/lib/chain-transactions/records";
import type { ChainDecision } from "@/lib/chain-waves/gateway";

/**
 * A new escrow's run-time checks against chain-exec `handlers/escrow.rs`
 * create (release 0.31.12), and a decision's result times against the
 * validator app's resultTimes (node-ui `escrow.js`, sha256
 * 3aaa340e7bbda5fc06478d62a5e8bc7397d8bdac0d59e46744dc5012c474f965).
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = 1_800_000_000_000;

const decision = (
  over: Partial<ChainDecision> = {},
  config: Record<string, unknown> = {}
): ChainDecision => ({
  decisionId: `0x${"d1".repeat(32)}` as Hex,
  legacyId: null,
  waveId: `0x${"a5".repeat(32)}` as Hex,
  configVersion: 1,
  status: "published",
  kind: "rank",
  config: {
    firstResult: String(T0),
    gaps: [String(DAY)],
    rolling: true,
    scheduleEnd: "0",
    ...config,
  },
  due: false,
  nextResultTime: T0 + 2 * DAY,
  ...over,
});

describe("a decision's result times", () => {
  it("rolls its gaps from the first", () => {
    expect(resultTimesOf(decision(), T0 + DAY, 3)).toEqual([
      T0 + DAY,
      T0 + 2 * DAY,
      T0 + 3 * DAY,
    ]);
  });

  it("walks its gaps once when it doesn't roll", () => {
    expect(
      resultTimesOf(
        decision(
          {},
          { gaps: [String(HOUR), String(2 * HOUR)], rolling: false }
        ),
        0
      )
    ).toEqual([T0, T0 + HOUR, T0 + 3 * HOUR]);
  });

  it("stops at its schedule's end", () => {
    expect(
      resultTimesOf(decision({}, { scheduleEnd: String(T0 + DAY) }), 0)
    ).toEqual([T0, T0 + DAY]);
  });

  it("has none without a first result", () => {
    expect(resultTimesOf(decision({}, { firstResult: "0" }), 0)).toEqual([]);
  });
});

describe("a prize's decision", () => {
  const at = T0 + 2 * DAY;

  it("pays on a published ranked vote not yet past its time", () => {
    expect(prizeDecisionRefusal(decision(), at)).toBeNull();
    expect(prizeDecisionRefusal(decision(), at + DAY)).toBeNull();
  });

  it.each<[string, ChainDecision | null, string]>([
    ["one not on the chain", null, "NOT_FOUND"],
    ["a draft", decision({ status: "draft" }), "TARGET_INACTIVE"],
    ["an ended one", decision({ status: "ended" }), "TARGET_INACTIVE"],
    ["an approval vote", decision({ kind: "approve" }), "TARGET_INACTIVE"],
    [
      "one without result times",
      decision({}, { firstResult: "0" }),
      "TARGET_INACTIVE",
    ],
    [
      "one already past that time",
      decision({ nextResultTime: at + 1 }),
      "TARGET_INACTIVE",
    ],
  ])("refuses %s", (_, d, want) => {
    expect(prizeDecisionRefusal(d, at)).toBe(want);
  });
});

describe("a held payment's controller", () => {
  it.each([
    [{ kind: "PERSON", status: "ACTIVE" }, null],
    [{ kind: "person", status: "held" }, null],
    [{ kind: "SHARED", status: "ACTIVE" }, "TARGET_INACTIVE"],
    [{ kind: "PERSON", status: "LEFT" }, "TARGET_INACTIVE"],
    [null, "TARGET_INACTIVE"],
  ])("%j: %s", (identity, want) => {
    expect(controllerRefusal(identity)).toBe(want);
  });
});

describe("the money put in now", () => {
  it("must be in the wallet once the fee is taken", () => {
    expect(fundingRefusal(5n, { balance: 7n, fee: 2n })).toBeNull();
    expect(fundingRefusal(5n, { balance: 6n, fee: 2n })).toBe(
      "INSUFFICIENT_BALANCE"
    );
    // Nothing put in now still leaves the fee to pay.
    expect(fundingRefusal(0n, { balance: 2n, fee: 2n })).toBeNull();
    expect(fundingRefusal(0n, { balance: 1n, fee: 2n })).toBe(
      "INSUFFICIENT_BALANCE"
    );
  });
});

it("has words for each refusal", () => {
  const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
  for (const name of ["NOT_FOUND", "TARGET_INACTIVE", "INSUFFICIENT_BALANCE"]) {
    const key = refusalKey("ESCROW_CREATE", { name });
    expect([name, key !== null && Object.hasOwn(messages, key)]).toEqual([
      name,
      true,
    ]);
  }
  // Its own words for each, which say what to do; a short balance names
  // the fee.
  for (const name of ["NOT_FOUND", "TARGET_INACTIVE", "INSUFFICIENT_BALANCE"]) {
    expect(refusalKey("ESCROW_CREATE", { name })).toBe(
      `transactions.records.ESCROW_CREATE.refused.${name}`
    );
  }
  expect(
    messages["transactions.records.ESCROW_CREATE.refused.INSUFFICIENT_BALANCE"]
  ).toMatch(/fee/);
});
