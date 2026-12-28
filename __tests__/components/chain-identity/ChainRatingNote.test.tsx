import { render, screen } from "@testing-library/react";
import ChainRatingNote from "@/components/chain-identity/ChainRatingNote";
import { chainGateway } from "@/lib/chain-identity/gateway";

jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/components/chain-identity/ChainSigningWallet", () => ({
  __esModule: true,
  default: () => <div data-testid="signing-wallet" />,
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getStatus: jest.fn() },
}));

const getStatus = chainGateway.getStatus as jest.Mock;
const SIGNS =
  "On the 6529 Network your wallet, or this browser's key, signs each rating.";

it("says the identity pays a rating before the switch", async () => {
  getStatus.mockResolvedValue({ ruleVersion: 6 });
  render(<ChainRatingNote />);
  expect(
    await screen.findByText(
      `${SIGNS} The fee comes from your identity's $fake6529.`
    )
  ).toBeInTheDocument();
});

it("says the wallet pays unless the identity's leftover covers it, from the switch", async () => {
  getStatus.mockResolvedValue({ ruleVersion: 7 });
  render(<ChainRatingNote />);
  expect(
    await screen.findByText(
      `${SIGNS} The fee comes from what is left on your identity if that covers it, otherwise from the wallet that signs, or for this browser's key, your identity's first wallet.`
    )
  ).toBeInTheDocument();
});

it("names no payer while the rule version is unknown", async () => {
  getStatus.mockRejectedValue(new Error("status unavailable"));
  render(<ChainRatingNote />);
  expect(await screen.findByText(SIGNS)).toBeInTheDocument();
  expect(screen.getByTestId("signing-wallet")).toBeInTheDocument();
  expect(screen.queryByText(/The fee comes from/)).not.toBeInTheDocument();
});
