import { signErrorText } from "@/components/transactions/txErrors";
import { mismatch, notYet } from "@/lib/chain-transactions/checkedRegistry";

describe("signErrorText", () => {
  it("keeps the wallet's explicit mismatch distinct from cancellation", () => {
    const message = "Ledger: The signature doesnt match the right address";
    for (const kind of ["send", "claim"] as const) {
      for (const error of [
        { code: 4001, cause: { message } },
        { code: "4001", details: message },
        { name: "UserRejectedRequestError", message },
      ]) {
        expect(signErrorText("en-US", error, kind)).toBe(
          "The Ledger signature didn't match the requested address. Stop and check that your wallet app and Ledger show the same address."
        );
      }
      expect(signErrorText("en-US", { code: 4001 }, kind)).toBe(
        "You didn't approve it, so nothing was sent."
      );
    }
  });

  it("says the 6529 Network doesn't take a change yet, in words apart from a draft that doesn't match", () => {
    expect(signErrorText("en-US", notYet("not open"), "send")).toBe(
      "The 6529 Network doesn't take this kind of change yet, so nothing was signed."
    );
    expect(signErrorText("en-US", mismatch("another amount"), "send")).toBe(
      "The 6529 Network sent back something other than what you asked for, so nothing was signed."
    );
  });
});
