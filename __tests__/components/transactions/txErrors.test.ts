import { signErrorText } from "@/components/transactions/txErrors";
import { mismatch, notYet } from "@/lib/chain-transactions/checkedRegistry";

describe("signErrorText", () => {
  it("says the 6529 Network doesn't take a change yet, in words apart from a draft that doesn't match", () => {
    expect(signErrorText("en-US", notYet("not open"), "send")).toBe(
      "The 6529 Network doesn't take this kind of change yet, so nothing was signed."
    );
    expect(signErrorText("en-US", mismatch("another amount"), "send")).toBe(
      "The 6529 Network sent back something other than what you asked for, so nothing was signed."
    );
  });
});
