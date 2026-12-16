/**
 * @jest-environment node
 */
import { exactAmount } from "@/lib/chain-transactions/do/units";

/**
 * An amount in base units written back exactly (units.ts exactAmount):
 * the whole part grouped in threes, every place of the fraction it has,
 * and none of the fraction's trailing zeros.
 */

describe("exactAmount", () => {
  it.each<[bigint, number, string]>([
    [0n, 18, "0"],
    [0n, 0, "0"],
    [5n * 10n ** 18n, 18, "5"],
    [10n ** 18n, 18, "1"],
    [2_500_000_000_000_000_000n, 18, "2.5"],
    [1_234_500_000_000_000_000_000n, 18, "1,234.5"],
    [1n, 18, "0.000000000000000001"],
    [10n ** 30n, 18, "1,000,000,000,000"],
    [1_500_000n, 6, "1.5"],
    [1_000_001n, 6, "1.000001"],
    [1_010n, 3, "1.01"],
    [-1_500_000n, 6, "-1.5"],
    [1_234_567n, 0, "1,234,567"],
  ])("writes %p at %p places as %p", (units, decimals, written) => {
    expect(exactAmount(units, decimals)).toBe(written);
  });

  it("writes one base unit at 50,000 places in full", () => {
    const written = exactAmount(1n, 50_000);
    expect(written).toHaveLength(50_002);
    expect(written.startsWith("0.0")).toBe(true);
    expect(written.at(-1)).toBe("1");
  });
});
