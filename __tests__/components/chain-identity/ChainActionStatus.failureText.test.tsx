import { render, screen } from "@testing-library/react";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import { moveToIdentityReason } from "@/components/chain-identity/chainErrorMessage";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";

// Shown when a move into an identity is refused (rule version 7 and later).
const MOVE_CLOSED =
  "Since 1 Dec, $fake6529 can't be moved into an identity. Keep it in your wallets.";

/** A failed move, worded as ChainIdentityFees words it. */
function showFailedMove(error: unknown) {
  render(
    <ChainRuleVersionContext value={7}>
      <ChainActionStatus
        state={{ kind: "failed", error }}
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
        failureReason={(e) => moveToIdentityReason("en-US", e)}
      />
    </ChainRuleVersionContext>
  );
}

it("says a move to an identity is closed, in plain words", () => {
  showFailedMove(
    new ChainGatewayError(422, "inadmissible", "0x010A BAD_ENUM, detail 196608")
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    `Nothing changed. ${MOVE_CLOSED}`
  );
  expect(screen.getByRole("alert")).not.toHaveTextContent("BAD_ENUM");
});

it("still says the fee was charged when the move failed in its block", () => {
  showFailedMove(
    new ChainOperationError("failed", "refused", "BAD_ENUM", {}, 196608)
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    `The change didn't go through, and its fee was still charged. ${MOVE_CLOSED}`
  );
});

it("keeps the general words for a failure the move has none for", () => {
  showFailedMove(
    new ChainGatewayError(422, "inadmissible", "0x2101 ADDRESS_BOUND, detail 1")
  );
  const alert = screen.getByRole("alert");
  expect(alert).not.toHaveTextContent(MOVE_CLOSED);
  expect(alert).toHaveTextContent(/^Nothing changed\. \S/);
});

it("keeps the fee link for a fee shortfall", () => {
  showFailedMove(
    new ChainGatewayError(422, "inadmissible", "0x0300 INSUFFICIENT_BALANCE")
  );
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    "#chain-identity-fees"
  );
  expect(screen.getByRole("alert")).not.toHaveTextContent(MOVE_CLOSED);
});
