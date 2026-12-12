/**
 * @jest-environment node
 */
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import {
  isTokenDecimals,
  MAX_TOKEN_DECIMALS,
  parseTokenAmount,
  tokenAmountText,
} from "@/lib/chain-assets/units";

/**
 * A token's amounts in its own decimal places, both ways: what is typed
 * into base units, and base units into text, at 0, 2, 6 and 18 places.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

describe("a token's decimal places", () => {
  it("are 0 to 18 whole places", () => {
    expect(MAX_TOKEN_DECIMALS).toBe(18);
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

describe("parseTokenAmount", () => {
  const unitsOf = (text: string, decimals: number) => {
    const parsed = parseTokenAmount(text, decimals);
    return "units" in parsed ? parsed.units : parsed.problem;
  };

  it("reads an amount in the token's own places, never 18 unless it has 18", () => {
    expect(unitsOf("1", 0)).toBe(1n);
    expect(unitsOf("1", 2)).toBe(100n);
    expect(unitsOf("1.5", 6)).toBe(1_500_000n);
    expect(unitsOf("0.01", 2)).toBe(1n);
    expect(unitsOf(".5", 1)).toBe(5n);
    expect(unitsOf("5.", 1)).toBe(50n);
    expect(unitsOf("1,234,567.89", 2)).toBe(123_456_789n);
    expect(unitsOf(" 3 ", 0)).toBe(3n);
    expect(unitsOf("1", 18)).toBe(10n ** 18n);
  });

  it("takes zeros past the token's places, never other digits", () => {
    expect(unitsOf("1.50", 1)).toBe(15n);
    expect(unitsOf("2.000", 0)).toBe(2n);
    expect(parseTokenAmount("1.05", 1)).toEqual({
      problem: "transactions.do.token.amount.smallest",
      values: { smallest: "0.1" },
    });
    expect(unitsOf("1.5", 0)).toBe("transactions.do.token.amount.whole");
    expect(unitsOf("0.0000001", 6)).toBe(
      "transactions.do.token.amount.smallest"
    );
  });

  it("says what's wrong with an empty, zero or malformed amount", () => {
    expect(unitsOf("", 2)).toBe("transactions.send.amount.enter");
    expect(unitsOf("   ", 2)).toBe("transactions.send.amount.enter");
    expect(unitsOf("0", 2)).toBe("transactions.send.amount.zero");
    expect(unitsOf("0.00", 2)).toBe("transactions.send.amount.zero");
    for (const text of [
      "1.2.3",
      "abc",
      "-1",
      "1e3",
      ".",
      "1,23",
      "12,3456",
      "1.0,5",
      ",100",
      "0x10",
    ]) {
      expect(unitsOf(text, 2)).toBe("transactions.send.amount.digits");
    }
  });

  it("refuses places outside 0 to 18", () => {
    expect(() => parseTokenAmount("1", 19)).toThrow(RangeError);
  });

  it("has words for every problem it names", () => {
    for (const key of [
      "transactions.send.amount.enter",
      "transactions.send.amount.digits",
      "transactions.send.amount.zero",
      "transactions.do.token.amount.smallest",
      "transactions.do.token.amount.whole",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
    expect(messages["transactions.do.token.amount.smallest"]).toContain(
      "{smallest}"
    );
  });
});
