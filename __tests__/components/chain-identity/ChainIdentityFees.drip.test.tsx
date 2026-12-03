import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Config } from "wagmi";
import ChainIdentityFees from "@/components/chain-identity/ChainIdentityFees";
import { requestDrip, type DripOutcome } from "@/lib/chain-identity/drip";

jest.mock("@/lib/chain-identity/drip", () => ({
  ...jest.requireActual("@/lib/chain-identity/drip"),
  requestDrip: jest.fn(),
}));

const WALLET = "0x00000000000000000000000000000000000000aa" as const;
const ASKING =
  "Asking 6529 for $fake6529. Check your wallet to sign the request; it costs nothing.";

const renderFees = () =>
  render(
    <ChainIdentityFees
      wallet={WALLET}
      config={{} as Config}
      principalId={null}
      currencyAsset={null}
      walletBalance={null}
      identityBalance={null}
      ruleVersion={9}
      onChanged={jest.fn()}
    />
  );

beforeEach(() => jest.clearAllMocks());

it("says it is asking for $fake6529, with a spinner, until 6529 answers", async () => {
  let answer: (outcome: DripOutcome) => void = () => undefined;
  (requestDrip as jest.Mock).mockImplementation(
    () =>
      new Promise<DripOutcome>((resolve) => {
        answer = resolve;
      })
  );
  renderFees();
  // The live region is there before anything happens, so each step is read.
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();

  fireEvent.click(screen.getByRole("button", { name: "Get $fake6529" }));
  expect(status).toHaveTextContent(ASKING);
  // The disabled button says why, through the same status line.
  expect(
    screen.getByRole("button", { name: "Get $fake6529" })
  ).toHaveAccessibleDescription(ASKING);
  expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByRole("button", { name: "Get $fake6529" })).toBeDisabled();

  await act(async () => answer({ kind: "already" }));
  expect(status).toHaveTextContent(
    "This wallet or its identity already got $fake6529 from 6529."
  );
  expect(status.querySelector("svg")).toBeNull();
  expect(screen.getByRole("button", { name: "Get $fake6529" })).toBeEnabled();
  expect(
    screen.getByRole("button", { name: "Get $fake6529" })
  ).not.toHaveAttribute("aria-describedby");
});
