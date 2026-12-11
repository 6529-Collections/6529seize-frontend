import { render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import UserPageWallets from "@/components/user/identity-page/UserPageWallets";
import WalletShortcuts from "@/components/user/identity-page/WalletShortcuts";
import { sumDecimals } from "@/lib/identity-page/sumDecimals";
import {
  useChainIdentityOf,
  useIdentityValidators,
  useWalletHoldings,
} from "@/components/user/identity-page/useIdentityChain";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import {
  NORTH_HOLDINGS,
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  north,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: jest.fn(() => false),
  isIdentityPageXtdhHidden: jest.fn(() => false),
}));
jest.mock("wagmi", () => ({
  useAccount: jest.fn(() => ({ address: undefined })),
  useConfig: jest.fn(() => ({})),
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/components/chain-identity/ChainIdentityWallets", () => ({
  __esModule: true,
  default: () => <div data-testid="chain-identity-wallets" />,
}));
// The wallets card itself has its own tests; here it lists each wallet with
// what the Wallets tab puts under its row.
jest.mock(
  "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses",
  () => ({
    __esModule: true,
    default: ({
      profile,
      walletDetails,
    }: {
      profile: { wallets: { wallet: string }[] };
      walletDetails?: (wallet: string) => React.ReactNode;
    }) => (
      <ul>
        {profile.wallets.map(({ wallet }) => (
          <li key={wallet} data-wallet={wallet}>
            {walletDetails?.(wallet)}
          </li>
        ))}
      </ul>
    ),
  })
);
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: () => true,
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useWalletHoldings: jest.fn(),
}));

const transactionsOn = jest.mocked(isTransactionsPageOn);
const auth = jest.mocked(useAuth);

function signedInAs(which: "northlight" | "quietharbor" | null) {
  auth.mockReturnValue({
    connectedProfile: which ? apiIdentity(which) : null,
  } as never);
}

beforeEach(() => {
  transactionsOn.mockReturnValue(false);
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  jest
    .mocked(useWalletHoldings)
    .mockReturnValue(settled(NORTH_HOLDINGS) as never);
});

describe("WalletShortcuts", () => {
  it("shows no buttons at all while the Transactions page is off", () => {
    transactionsOn.mockReturnValue(false);
    const { container } = render(<WalletShortcuts />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("links Send, Claim and Ask for $fake6529 into the Transactions page when on", () => {
    transactionsOn.mockReturnValue(true);
    render(<WalletShortcuts />);
    expect(screen.getByRole("link", { name: "Send" })).toHaveAttribute(
      "href",
      "/transactions/send"
    );
    expect(screen.getByRole("link", { name: "Claim" })).toHaveAttribute(
      "href",
      "/transactions/claim"
    );
    expect(
      screen.getByRole("link", { name: "Ask for $fake6529" })
    ).toHaveAttribute("href", "/transactions/ask");
  });
});

describe("UserPageWallets", () => {
  it("shows the total and each wallet's $fake6529, holdings and what waits", () => {
    signedInAs(null);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.getByText("15,680.5 $fake6529")).toBeInTheDocument();
    expect(screen.getByText("12,480.5")).toBeInTheDocument();
    expect(screen.getByText("3,200")).toBeInTheDocument();
    expect(
      screen.getByText("8 pieces of 2 works · 120 GOLD")
    ).toBeInTheDocument();
    expect(
      screen.getByText("25 $fake6529 waiting to claim")
    ).toBeInTheDocument();
    // The validator mark sits on the wallet that stands for the identity.
    const standing = document.querySelector(
      `[data-wallet="${north.validatorWallet}"]`
    );
    expect(
      standing?.querySelector("[aria-label='Runs a validator'], [role='img']")
    ).not.toBeNull();
  });

  it("offers no shortcuts or wallet changes on someone else's identity, switch on or off", () => {
    transactionsOn.mockReturnValue(true);
    signedInAs("quietharbor");
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(
      screen.queryByRole("link", { name: "Send" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("Add a wallet or leave this identity")
    ).not.toBeInTheDocument();
  });

  it("on your own identity, offers the shortcuts only while the switch is on", () => {
    signedInAs("northlight");
    transactionsOn.mockReturnValue(false);
    const { rerender } = render(
      <UserPageWallets profile={apiIdentity("northlight")} />
    );
    expect(
      screen.queryByRole("link", { name: "Send" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Add a wallet or leave this identity" })
    ).toHaveAttribute("href", "/network/identity#chain-identity-wallets");
    transactionsOn.mockReturnValue(true);
    rerender(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("link", { name: "Send" })).toBeInTheDocument();
  });
});

describe("sumDecimals", () => {
  it("adds decimal strings exactly", () => {
    expect(sumDecimals(["12480.5", "3200", "0"])).toBe("15680.5");
    expect(sumDecimals(["0.1", "0.2"])).toBe("0.3");
    expect(sumDecimals(["0.000000000000000001", "1"])).toBe(
      "1.000000000000000001"
    );
    expect(sumDecimals([])).toBe("0");
  });
});
