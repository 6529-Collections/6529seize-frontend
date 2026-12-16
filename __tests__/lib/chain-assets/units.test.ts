/**
 * @jest-environment node
 */
import { isTokenDecimals, tokenAmountText } from "@/lib/chain-assets/units";

/**
 * A token's amounts in its own decimal places: base units into text, at
 * 0, 2, 3, 6 and 18 places.
 */

describe("a token's decimal places", () => {
  it("are 0 to 18 whole places", () => {
    expect([0, 6, 18].every(isTokenDecimals)).toBe(true);
    expect([-1, 19, 2.5, "2", null].some(isTokenDecimals)).toBe(false);
  });
});

describe("tokenAmountText", () => {
  it("writes base units in the token's own places, exactly", () => {
    expect(tokenAmountText(1_234_500n, 3)).toBe("1,234.5");
    expect(tokenAmountText(7n, 0)).toBe("7");
    expect(tokenAmountText(1_000_000n, 0)).toBe("1,000,000");
    expect(tokenAmountText(1n, 6)).toBe("0.000001");
    expect(tokenAmountText(250n, 2)).toBe("2.5");
    expect(tokenAmountText(10n ** 18n, 18)).toBe("1");
    expect(tokenAmountText(21_000_000_000n * 10n ** 18n + 1n, 18)).toBe(
      "21,000,000,000.000000000000000001"
    );
  });

  it("refuses a negative amount or places outside 0 to 18", () => {
    expect(() => tokenAmountText(-1n, 2)).toThrow(RangeError);
    expect(() => tokenAmountText(1n, 19)).toThrow(RangeError);
  });
});
