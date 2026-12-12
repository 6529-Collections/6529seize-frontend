import { formatMoney } from "@/lib/identity-page/formatMoney";

describe("formatMoney", () => {
  it("shows two decimals, as the validator app does", () => {
    expect(formatMoney("en-US", "15680.5")).toBe("15,680.50");
    expect(formatMoney("en-US", "12480.5")).toBe("12,480.50");
    expect(formatMoney("en-US", "3200")).toBe("3,200.00");
    expect(formatMoney("en-US", "0")).toBe("0.00");
  });

  it("rounds down to two decimals, never up", () => {
    expect(formatMoney("en-US", "0.125")).toBe("0.12");
    expect(formatMoney("en-US", "0.999")).toBe("0.99");
    expect(formatMoney("en-US", "5680732.244074909294585999")).toBe(
      "5,680,732.24"
    );
    expect(formatMoney("en-US", "0.000000000000000001")).toBe("0.00");
  });

  it("keeps every digit of the largest amount the chain holds", () => {
    // 2^128 - 1 base units, 18 decimals.
    expect(
      formatMoney("en-US", "340282366920938463463.374607431768211455")
    ).toBe("340,282,366,920,938,463,463.37");
  });
});
