import { formatFake6529Money } from "@/components/chain-identity/chainAmount";

const UNIT = 10n ** 18n;

describe("formatFake6529Money", () => {
  it("shows two decimals, as cards and rows show amounts", () => {
    expect(formatFake6529Money("en-US", 0n)).toBe("0.00");
    expect(formatFake6529Money("en-US", 2n * UNIT)).toBe("2.00");
    expect(formatFake6529Money("en-US", 12_480n * UNIT + UNIT / 2n)).toBe(
      "12,480.50"
    );
  });

  it("rounds down, so it never shows a cent the balance doesn't hold", () => {
    expect(formatFake6529Money("en-US", UNIT - 1n)).toBe("0.99");
    expect(formatFake6529Money("en-US", UNIT / 1000n)).toBe("0.00");
  });
});
