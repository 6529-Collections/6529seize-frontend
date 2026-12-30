import { render, screen } from "@testing-library/react";
import ChainActionStatus, {
  ChainFeesHrefContext,
} from "@/components/chain-identity/ChainActionStatus";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";

// The payer's balance didn't cover the fee.
const SHORT = {
  kind: "failed",
  error: new ChainGatewayError(
    422,
    "inadmissible",
    "0x0305 FEE_UNCOVERED, detail 0"
  ),
} as const;

const status = () => (
  <ChainActionStatus state={SHORT} onConfirm={jest.fn()} onCancel={jest.fn()} />
);

describe("the link a change its fee stopped gives", () => {
  it("goes to $fake6529 for fees on the same page by default, as on /network/identity", () => {
    render(status());
    expect(
      screen.getByRole("link", { name: "Get $fake6529 for fees." })
    ).toHaveAttribute("href", "#chain-identity-fees");
  });

  it("goes where the page says $fake6529 for fees is: the Wallets tab on the identity page", () => {
    render(
      <ChainFeesHrefContext value="/tester_one/wallets#chain-identity-fees">
        {status()}
      </ChainFeesHrefContext>
    );
    expect(
      screen.getByRole("link", { name: "Get $fake6529 for fees." })
    ).toHaveAttribute("href", "/tester_one/wallets#chain-identity-fees");
  });
});
