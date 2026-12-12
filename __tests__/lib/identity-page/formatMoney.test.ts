import { formatMoney } from "@/lib/identity-page/formatMoney";

describe("formatMoney", () => {
  it("shows two decimals, as the validator app does", () => {
    expect(formatMoney("en-US", "15680.5")).toBe("15,680.50");
    expect(formatMoney("en-US", "12480.5")).toBe("12,480.50");
    expect(formatMoney("en-US", "3200")).toBe("3,200.00");
    expect(formatMoney("en-US", "0")).toBe("0.00");
  });

  it("keeps digits past the second", () => {
    expect(formatMoney("en-US", "0.125")).toBe("0.125");
  });
});
