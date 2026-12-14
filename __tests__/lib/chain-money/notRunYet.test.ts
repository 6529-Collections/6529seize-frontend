/**
 * @jest-environment node
 */
import { encodeCe, toHex } from "@/lib/chain/codec/ce";
import { mayOffer, NOT_RUN_YET } from "@/lib/chain-money/notRunYet";
import {
  ALL_HOLDS,
  AWARD_MODE,
  CLAIM_ALL,
  HOLD_ACTION,
  MONEY_OPERATIONS,
  type MoneyOpName,
} from "@/lib/chain-money/ops";
import { offeredGroups } from "@/lib/chain-transactions/rows";

const NAMES = Object.keys(MONEY_OPERATIONS) as MoneyOpName[];

describe("the money operations no screen offers yet", () => {
  it("are the delayed payments and the awards, and only those", () => {
    expect(NAMES.filter((name) => !mayOffer(name))).toEqual([
      "PAYMENT_HOLD",
      "AWARD_DELIVERY_SET",
      "AWARD_CLAIM",
    ]);
    expect([...NOT_RUN_YET].every((name) => NAMES.includes(name))).toBe(true);
  });

  it("are the ones the page lists as made on no screen yet", () => {
    const rows = offeredGroups(new Set(NAMES), null).flatMap((g) => g.rows);
    for (const name of NAMES) {
      const own = rows.filter((row) => row.op === name);
      expect(own.length).toBeGreaterThan(0);
      for (const row of own) {
        expect({ name, notYet: row.where.kind === "notYet" }).toEqual({
          name,
          notYet: NOT_RUN_YET.has(name),
        });
      }
    }
  });
});

describe("the values the delayed payments and the awards name", () => {
  it("are the chain's own", () => {
    expect(HOLD_ACTION).toEqual({ HOLD: 1, CANCEL: 2 });
    expect(ALL_HOLDS).toBe(`0x${"0".repeat(64)}`);
    expect(AWARD_MODE).toEqual({ AUTO: 1, CLAIM: 2 });
    expect(CLAIM_ALL).toBe(0n);
  });

  it("encode a cancel of every hold, a delivery mode and a claim of all", () => {
    const cancelAll = encodeCe(MONEY_OPERATIONS.PAYMENT_HOLD.body, {
      action: HOLD_ACTION.CANCEL,
      opType: 0,
      opVersion: 0,
      body: "0x",
      holdId: ALL_HOLDS,
    });
    // action, opType, opVersion, the body's length and the holdId.
    expect(toHex(cancelAll)).toBe(
      `0x02000000${"00".repeat(4)}${"00".repeat(32)}`
    );
    const mode = encodeCe(MONEY_OPERATIONS.AWARD_DELIVERY_SET.body, {
      mode: AWARD_MODE.CLAIM,
    });
    expect(toHex(mode)).toBe("0x02");
    const claim = encodeCe(MONEY_OPERATIONS.AWARD_CLAIM.body, {
      amount: CLAIM_ALL,
      maxCredits: 3,
    });
    expect(toHex(claim)).toBe(`0x${"00".repeat(16)}0003`);
  });
});
