import { render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import IdentityNeedsYou from "@/components/user/identity-page/IdentityNeedsYou";
import {
  useChainIdentityOf,
  useIdentityValidators,
  useWaitingApprovals,
  useWalletHoldings,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_HOLDINGS,
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useWalletHoldings: jest.fn(),
  useWaitingApprovals: jest.fn(),
}));

const auth = jest.mocked(useAuth);
const holdings = jest.mocked(useWalletHoldings);
const approvals = jest.mocked(useWaitingApprovals);

beforeEach(() => {
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  holdings.mockReturnValue(settled(NORTH_HOLDINGS) as never);
  approvals.mockReturnValue(
    settled([
      {
        sharedWallet: north.sharedWallet as `0x${string}`,
        approvals: 1,
        needed: 2,
      },
    ]) as never
  );
});

describe("IdentityNeedsYou", () => {
  it("lists $fake6529 to claim and a shared wallet's payment on your own identity", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    render(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(
      screen.getByRole("heading", { name: "Anything that needs you" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("25 $fake6529 waits for 0xa1c4…9f02 to claim")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute(
      "href",
      "/northlight/wallets"
    );
    expect(
      screen.getByText(
        "A payment from shared wallet 0x2b7d…2e90 waits for your approval (1 of 2)"
      )
    ).toBeInTheDocument();
  });

  it("shows nothing to a visitor or on someone else's identity, and reads nothing for them", () => {
    auth.mockReturnValue({ connectedProfile: null } as never);
    const { container, rerender } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
    expect(holdings).toHaveBeenLastCalledWith([]);
    expect(approvals).toHaveBeenLastCalledWith([], false);

    auth.mockReturnValue({
      connectedProfile: apiIdentity("quietharbor"),
    } as never);
    rerender(<IdentityNeedsYou profile={apiIdentity("northlight")} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing on your own identity when nothing waits", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    holdings.mockReturnValue(
      settled(NORTH_HOLDINGS.map((row) => ({ ...row, waiting: "0" }))) as never
    );
    approvals.mockReturnValue(settled([]) as never);
    const { container } = render(
      <IdentityNeedsYou profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
