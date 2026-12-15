import { editionCountRule } from "@/components/stream-sepolia/format";

describe("editionCountRule", () => {
  it("states the tie rule for a margin of zero", () => {
    expect(editionCountRule(0, "en-US")).toBe(
      "The count that raises the most ETH wins. If several counts raise the same amount, the largest of them wins."
    );
  });

  it("states a margin as a percentage of the best revenue", () => {
    expect(editionCountRule(10_000, "en-US")).toContain("within 10% of that amount");
  });

  it("keeps the decimals of a margin under 1%, so it never reads as 0%", () => {
    const line = editionCountRule(300, "en-US");
    expect(line).toContain("within 0.3% of that amount");
    expect(line).not.toContain("within 0%");
  });
});
