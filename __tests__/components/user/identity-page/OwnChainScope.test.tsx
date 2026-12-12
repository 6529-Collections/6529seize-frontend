import { render, screen } from "@testing-library/react";
import { useContext } from "react";
import { ChainFeesHrefContext } from "@/components/chain-identity/ChainActionStatus";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";
import OwnChainScope from "@/components/user/identity-page/OwnChainScope";

let mockParams: Record<string, string> | null = { user: "Northlight" };
jest.mock("next/navigation", () => ({
  useParams: () => mockParams,
}));

function Reads() {
  const feesHref = useContext(ChainFeesHrefContext);
  const ruleVersion = useContext(ChainRuleVersionContext);
  return (
    <output data-testid="reads">{`${feesHref} ${String(ruleVersion)}`}</output>
  );
}

describe("OwnChainScope", () => {
  beforeEach(() => {
    mockParams = { user: "Northlight" };
  });

  it("sends a change its fee stopped to $fake6529 for fees on the Wallets tab, at the chain's rule version", () => {
    render(
      <OwnChainScope ruleVersion={9}>
        <Reads />
      </OwnChainScope>
    );
    expect(screen.getByTestId("reads")).toHaveTextContent(
      "/northlight/wallets#chain-identity-fees 9"
    );
  });

  it("links to $fake6529 for fees on the same page without an identity in the address", () => {
    mockParams = null;
    render(
      <OwnChainScope ruleVersion={null}>
        <Reads />
      </OwnChainScope>
    );
    expect(screen.getByTestId("reads")).toHaveTextContent(
      "#chain-identity-fees null"
    );
  });
});
