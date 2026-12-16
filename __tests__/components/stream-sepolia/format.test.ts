import { editionCountRule } from "@/components/stream-sepolia/format";

describe("editionCountRule", () => {
  it("states the tie rule for a margin of zero", () => {
    expect(editionCountRule(0, "en-US")).toBe(
      "The count that raises the most ETH wins. If several counts raise the same amount, the largest of them wins."
    );
  });

  it.each([
    [1, "0.001%"],
    [1_000, "1%"],
    [1_500, "1.5%"],
    [10_000, "10%"],
    [10_250, "10.25%"],
  ] as const)("shows the exact margin for %i shares", (shares, expected) => {
    expect(editionCountRule(shares, "en-US")).toContain(`within ${expected} of that amount`);
  });

  it("keeps the decimals of a margin under 1%, so it never reads as 0%", () => {
    const line = editionCountRule(300, "en-US");
    expect(line).toContain("within 0.3% of that amount");
    expect(line).not.toContain("within 0%");
  });
});
