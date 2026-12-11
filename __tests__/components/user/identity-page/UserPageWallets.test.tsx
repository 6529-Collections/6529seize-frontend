import { render, screen, within } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import UserPageWallets from "@/components/user/identity-page/UserPageWallets";
import WalletShortcuts from "@/components/user/identity-page/WalletShortcuts";
import { sumDecimals } from "@/lib/identity-page/sumDecimals";
import {
  useChainIdentityOf,
  useIdentityValidators,
  useWalletHoldings,
  useWalletRules,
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
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({ address: undefined })),
}));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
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
      walletBadge,
      walletOpenDetails,
    }: {
      profile: { wallets: { wallet: string }[] };
      walletDetails?: (wallet: string) => React.ReactNode;
      walletBadge?: (wallet: string) => React.ReactNode;
      walletOpenDetails?: (wallet: string) => React.ReactNode;
    }) => (
      <ul>
        {profile.wallets.map(({ wallet }) => (
          <li key={wallet} data-wallet={wallet}>
            <span data-badge="">{walletBadge?.(wallet)}</span>
            {walletDetails?.(wallet)}
            {walletOpenDetails?.(wallet)}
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
  useWalletRules: jest.fn(),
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
  jest.mocked(useWalletRules).mockReturnValue(
    settled([
      {
        wallet: north.primary,
        dailyLimit: "100",
        recovery: true,
        contacts: 1,
      },
      {
        wallet: north.validatorWallet,
        dailyLimit: null,
        recovery: false,
        contacts: 0,
      },
    ]) as never
  );
  jest
    .mocked(useSeizeConnectContext)
    .mockReturnValue({ address: undefined } as never);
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
    expect(screen.getByText("15,680.50 $fake6529")).toBeInTheDocument();
    expect(screen.getByText("12,480.50")).toBeInTheDocument();
    expect(screen.getByText("3,200.00")).toBeInTheDocument();
    expect(screen.getByText("0.00")).toBeInTheDocument();
    expect(
      screen.getByText("8 NFTs on the 6529 chain, from 2 works · 120 GOLD")
    ).toBeInTheDocument();
    expect(
      screen.getByText("25.00 $fake6529 waiting to claim")
    ).toBeInTheDocument();
    // The validator mark and its words sit by the address of the wallet
    // that runs the validators, not by its balance.
    const badges = document.querySelectorAll("[data-runs-validators]");
    expect(badges).toHaveLength(1);
    expect(
      badges[0]?.closest(`[data-wallet="${north.validatorWallet}"]`)
    ).not.toBeNull();
    expect(badges[0]).toHaveTextContent("Runs 2 validators");
    expect(badges[0]?.closest("[data-badge]")).not.toBeNull();
    // The badge sits inside the card's open button, so its mark is a
    // picture, never a button of its own.
    expect(badges[0]?.querySelector("button")).toBeNull();
    // Its words say what the mark says; a screen reader hears them once.
    expect(
      within(badges[0] as HTMLElement).queryByRole("img", {
        name: "Runs a validator",
      })
    ).toBeNull();
    // Someone else's page shows no daily limits.
    expect(screen.queryByText(/a day$/)).not.toBeInTheDocument();
  });

  it("signed in with one of your wallets: Add a wallet, Leave this identity, and each wallet's rules read-only", () => {
    signedInAs("northlight");
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    for (const name of ["Add a wallet", "Leave this identity"]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        "/network/identity#chain-identity-wallets"
      );
    }
    expect(screen.queryByText(/^Connect one of/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Can send up to 100.00 $fake6529 a day")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Recovery set · 1 recovery contact")
    ).toBeInTheDocument();
    expect(screen.getByText("No daily limit yet")).toBeInTheDocument();
    expect(screen.getByText("No recovery set")).toBeInTheDocument();
    expect(
      screen.getAllByText(
        "You change a wallet's daily limit and recovery in the validator app."
      ).length
    ).toBeGreaterThan(0);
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
