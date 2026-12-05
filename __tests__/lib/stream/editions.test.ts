import {
  bidStanding,
  clearingCandidates,
  parseTypedEth,
  stepAtOrBelow,
  raiseTargetStep,
  unitsByStepFrom,
} from "@/lib/stream/editions";

// The first steps of the launch ladder (0.0001 ETH at step 0, 48 steps per tenfold).
const PRICES = [100n, 105n, 110n, 115n, 121n, 127n, 133n, 140n, 147n, 154n].map(
  (mantissa) => mantissa * 1_000_000_000_000n
);

describe("clearingCandidates", () => {
  it("has no result with no bids", () => {
    const result = clearingCandidates({ prices: PRICES, unitsByStep: [], cap: 0, marginShare: 10_000 });
    expect(result.pick).toBe(-1);
    expect(result.candidates).toHaveLength(0);
  });

  it("picks the count that raises the most", () => {
    // 1 at step 9, 1 at step 5: 1 x 154 = 154 vs 2 x 127 = 254.
    const units = [0, 0, 0, 0, 0, 1, 0, 0, 0, 1];
    const result = clearingCandidates({ prices: PRICES, unitsByStep: units, cap: 0, marginShare: 10_000 });
    expect(result.candidates.map((c) => c.count)).toEqual([1, 2]);
    expect(result.candidates[result.pick]).toMatchObject({ step: 5, count: 2 });
  });

  it("prefers a larger count within the margin of the best revenue", () => {
    // 10 at step 9 (1540) vs 11 at step 0 (1100): 1100 < 90% of 1540, so 10 wins.
    let units = [1, 0, 0, 0, 0, 0, 0, 0, 0, 10];
    let result = clearingCandidates({ prices: PRICES, unitsByStep: units, cap: 0, marginShare: 10_000 });
    expect(result.candidates[result.pick]?.count).toBe(10);
    // 10 at step 1 (1050) vs 11 at step 0 (1100): 11 is the best and wins.
    units = [1, 10];
    result = clearingCandidates({ prices: PRICES, unitsByStep: units, cap: 0, marginShare: 10_000 });
    expect(result.candidates[result.pick]?.count).toBe(11);
  });

  it("stops at the cap", () => {
    const units = [5, 0, 3, 0, 4];
    const result = clearingCandidates({ prices: PRICES, unitsByStep: units, cap: 6, marginShare: 10_000 });
    // Step 4 gives 4 copies and step 2 gives min(7, 6) = 6. The scan stops before step 0,
    // because the 7 units above it already reach the cap of 6.
    expect(result.candidates.map((c) => [c.step, c.count])).toEqual([
      [4, 4],
      [2, 6],
    ]);
  });
});

describe("unitsByStepFrom", () => {
  it("places stepTotals from the low step", () => {
    expect(unitsByStepFrom(3, [2n, 0n, 1n])).toEqual([0, 0, 0, 2, 0, 1]);
  });
});

describe("bidStanding", () => {
  it("is in above the price line, out below it, partly in on a rationed line", () => {
    expect(bidStanding({ step: 5, clearingStep: 3, rationed: false })).toBe("in");
    expect(bidStanding({ step: 2, clearingStep: 3, rationed: false })).toBe("out");
    expect(bidStanding({ step: 3, clearingStep: 3, rationed: false })).toBe("in");
    expect(bidStanding({ step: 3, clearingStep: 3, rationed: true })).toBe("part");
    expect(bidStanding({ step: 3, clearingStep: null, rationed: false })).toBe("out");
  });
});

describe("stepAtOrBelow", () => {
  it("takes the highest ladder price at or below the typed price, never a higher one", () => {
    expect(stepAtOrBelow(PRICES, 120_000_000_000_000n)).toBe(3);
    expect(stepAtOrBelow(PRICES, 121_000_000_000_000n)).toBe(4);
    expect(stepAtOrBelow(PRICES, 104_999_999_999_999n)).toBe(0);
    expect(stepAtOrBelow(PRICES, 999_000_000_000_000n)).toBe(9);
  });
  it("gives no step below the lowest (the page says the minimum instead of rounding up)", () => {
    expect(stepAtOrBelow(PRICES, 1n)).toBeNull();
    expect(stepAtOrBelow(PRICES, 99_999_999_999_999n)).toBeNull();
    expect(stepAtOrBelow(PRICES, 100_000_000_000_000n)).toBe(0);
  });
});

describe("parseTypedEth", () => {
  it("reads plain decimals exactly, with a comma or a dot", () => {
    expect(parseTypedEth("0.0015")).toBe(1_500_000_000_000_000n);
    expect(parseTypedEth("0,0015")).toBe(1_500_000_000_000_000n);
    expect(parseTypedEth(".5")).toBe(500_000_000_000_000_000n);
    expect(parseTypedEth("0.000000000000000001")).toBe(1n);
  });
  it("refuses anything that is not a plain decimal", () => {
    for (const text of ["0x10", "1e-3", "-1", "abc", "", "0.0000000000000000001", "1.2.3"]) expect(parseTypedEth(text)).toBeNull();
  });
});

describe("raiseTargetStep", () => {
  it("moves the bid instead of counting it twice", () => {
    // Bids: others hold 1 unit at step 9, and mine is 1 unit at step 0. Clearing picks 2 units at
    // step 0 only if 2 x 100 >= 0.9 x the best total. The totals are 154 for 1 unit at step 9 and 200
    // for 2 units at step 0, so clearing picks 2 units at step 0. Mine is already in, so the raise
    // target for my 1 unit at step 0 is step 1 at most.
    const target = raiseTargetStep({
      prices: PRICES,
      unitsByStep: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      cap: 0,
      marginShare: 10_000,
      fromStep: 0,
      quantity: 1,
    });
    expect(target).toBe(1);
  });

  it("finds the step that gets an out bid in", () => {
    // Others hold 10 units at step 9 (1540). Mine is 1 unit at step 0, which is out today
    // (11 x 100 = 1100 < 0.9 x 1540).
    const target = raiseTargetStep({
      prices: PRICES,
      unitsByStep: [1, 0, 0, 0, 0, 0, 0, 0, 0, 10],
      cap: 0,
      marginShare: 10_000,
      fromStep: 0,
      quantity: 1,
    });
    // At step 9 it joins the 10 there: 11 x 154 wins.
    expect(target).not.toBeNull();
    expect(target!).toBeGreaterThan(0);
  });

  it("returns null when a cap leaves no room", () => {
    expect(
      raiseTargetStep({
        prices: PRICES,
        unitsByStep: [1, 0, 0, 0, 0, 0, 0, 0, 0, 3],
        cap: 3,
        marginShare: 10_000,
        fromStep: 0,
        quantity: 1,
      })
    ).toBeNull();
  });
});
