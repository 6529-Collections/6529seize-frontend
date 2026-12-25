import { useHasHydrated } from "@/hooks/useHasHydrated";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useChainIdentityData } from "@/components/chain-identity/useChainIdentityData";
import { useIdentityPageDecision } from "@/components/chain-identity/useIdentityPageHandle";
import UserPageWallets from "@/components/user/identity-page/UserPageWallets";
import WalletShortcuts from "@/components/user/identity-page/WalletShortcuts";
import { sumDecimals } from "@/lib/identity-page/sumDecimals";
import {
  useChainControlOf,
  useIdentityControl,
  useChainIdentityOf,
  useIdentityValidators,
  useWalletHoldings,
  useWalletRules,
} from "@/components/user/identity-page/useIdentityChain";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import {
  NORTH_CONTROL,
  NORTH_HOLDINGS,
  NORTH_VALIDATORS,
  OPS,
  apiIdentity,
  chainData,
  chainIdentity,
  failed,
  madeWalletInQuietharbor,
  north,
  quiet,
  settled,
  waiting,
} from "./identityPageTestFixture";

// Render the lazy section synchronously in the owner tests.
jest.mock("@/components/user/identity-page/OwnTabToolsLazy", () => ({
  OwnWalletTools: jest.requireActual<
    typeof import("@/components/user/identity-page/OwnWalletTools")
  >("@/components/user/identity-page/OwnWalletTools").default,
}));
jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({ address: undefined })),
}));
jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: jest.fn(() => true),
}));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: jest.fn(() => false),
}));
jest.mock("wagmi", () => ({
  useAccount: jest.fn(() => ({ address: undefined })),
  useConfig: jest.fn(() => ({})),
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: jest.fn(() => false),
}));
// The props the wallet changes get, for the tests to read.
let mockChainWallets: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainIdentityWallets", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockChainWallets = props;
    return <div data-testid="chain-identity-wallets" />;
  },
}));
jest.mock("@/components/chain-identity/useChainIdentityData", () => ({
  useChainIdentityData: jest.fn(),
}));
// /network/identity's redirect decision has its own tests; here it says
// whether that page stays for the wallet signed in (null) or opens yours.
jest.mock("@/components/chain-identity/useIdentityPageHandle", () => ({
  useIdentityPageDecision: jest.fn(() => "northlight"),
}));
// /network/identity's sections have their own tests; here they show what
// they are given.
let mockFees: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainIdentityFees", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockFees = props;
    return <section id="chain-identity-fees" data-testid="fees" />;
  },
}));
let mockJoins: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainJoinRequests", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockJoins = props;
    return <div data-testid="join-requests" />;
  },
}));
jest.mock("@/components/chain-identity/ChainFollowedStatus", () => ({
  __esModule: true,
  default: ({ txId, final }: { txId: string; final: boolean }) => (
    <div data-testid="followed" data-tx={txId} data-final={String(final)} />
  ),
}));
// The wallets card itself has its own tests; here it lists each wallet with
// what the Wallets tab puts under its row.
jest.mock(
  "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses",
  () => ({
    __esModule: true,
    default: ({
      profile,
      header,
      walletDetails,
      walletBadge,
      walletOpenDetails,
      countLabel,
    }: {
      profile: { wallets: { wallet: string }[] };
      header: { title: React.ReactNode; total: React.ReactNode };
      walletDetails?: (wallet: string) => React.ReactNode;
      walletBadge?: (wallet: string) => React.ReactNode;
      walletOpenDetails?: (wallet: string) => React.ReactNode;
      countLabel?: React.ReactNode;
    }) => (
      <>
        {header.title}
        {header.total}
        <ul data-count-label={countLabel ?? ""}>
          {profile.wallets.map(({ wallet }) => (
            <li key={wallet} data-wallet={wallet}>
              <span data-badge="">{walletBadge?.(wallet)}</span>
              {/* As the row does: a body only for details it is given. */}
              {walletDetails?.(wallet) == null ? null : (
                <div data-details="">{walletDetails(wallet)}</div>
              )}
              {walletOpenDetails?.(wallet)}
            </li>
          ))}
        </ul>
      </>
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
  useChainControlOf: jest.fn(() => ({ data: undefined })),
  useIdentityControl: jest.fn(() => ({ data: undefined, isPending: true })),
}));

const transactionsOn = jest.mocked(isTransactionsPageOn);
const auth = jest.mocked(useAuth);

function signedInAs(which: "northlight" | "quietharbor" | null) {
  auth.mockReturnValue({
    connectedProfile: which ? apiIdentity(which) : null,
  } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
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
  jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
  jest.mocked(useIdentityPageDecision).mockReturnValue("northlight");
  mockFees = null;
  mockJoins = null;
});

/** The line the Wallets tab shows where your wallet changes would be. */
const manageLine = () => document.querySelector("[data-manage-wallets-line]");
/**
 * The wallets to connect, once northlight's made wallet is elsewhere: after
 * "This wallet is in another identity on the 6529 chain.", so it doesn't
 * name the chain again.
 */
const SWITCH_TO = `To add a wallet or leave this identity, connect one of northlight's wallets: 0x5eed…a1b2, 0xa1c4…9f02.`;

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
    expect(document.querySelector("[data-wallets-total]")).toHaveTextContent(
      /^15,680\.50 \$fake6529$/
    );
    expect(screen.getByText("12,480.50")).toBeInTheDocument();
    expect(screen.getByText("3,200.00")).toBeInTheDocument();
    expect(screen.getByText("0.00")).toBeInTheDocument();
    expect(
      screen.getByText("8 NFTs on the 6529 Network, from 2 works · 120 GOLD")
    ).toBeInTheDocument();
    expect(
      screen.getByText("25.00 $fake6529 waiting to claim")
    ).toBeInTheDocument();
    // The words sit by the address of the wallet that runs the
    // validators, not by its balance.
    const badges = document.querySelectorAll("[data-runs-validators]");
    expect(badges).toHaveLength(1);
    expect(
      badges[0]?.closest(`[data-wallet="${north.validatorWallet}"]`)
    ).not.toBeNull();
    expect(badges[0]).toHaveTextContent("Runs 2 validators");
    expect(badges[0]?.closest("[data-badge]")).not.toBeNull();
    // The badge sits inside the card's open button: words only, never a
    // button of its own, and no validator mark anywhere on the tab.
    expect(badges[0]?.querySelector("button")).toBeNull();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
    // Someone else's page shows no daily limits.
    expect(screen.queryByText(/a day$/)).not.toBeInTheDocument();
  });

  it("rounds the total and each balance down to two decimals", () => {
    signedInAs(null);
    jest.mocked(useWalletHoldings).mockReturnValue(
      settled([
        { ...NORTH_HOLDINGS[0]!, balance: "0" },
        { ...NORTH_HOLDINGS[1]!, balance: "5680732.244074909294585999" },
        { ...NORTH_HOLDINGS[2]!, balance: "0.009" },
      ]) as never
    );
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    // The exact sum is 5,680,732.253074909294585999: summed first, then
    // rounded down.
    expect(document.querySelector("[data-wallets-total]")).toHaveTextContent(
      /^5,680,732\.25 \$fake6529$/
    );
    expect(screen.getByText("5,680,732.24")).toBeInTheDocument();
    expect(screen.getAllByText("0.00")).toHaveLength(2);
    expect(screen.queryByText(/\.\d{3}/)).not.toBeInTheDocument();
  });

  it("counts the wallets it lists, with no consolidation limit", () => {
    signedInAs(null);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    const list = document.querySelector("[data-count-label]");
    expect(list).toHaveAttribute("data-count-label", "3 wallets");
  });

  it("counts one wallet in the singular", () => {
    signedInAs(null);
    const northlight = apiIdentity("northlight");
    render(
      <UserPageWallets
        profile={{
          ...northlight,
          wallets: northlight.wallets!.slice(0, 1),
        }}
      />
    );
    const list = document.querySelector("[data-count-label]");
    expect(list).toHaveAttribute("data-count-label", "1 wallet");
  });

  it("before the chain's changes are switched on: each wallet's rules read-only, and no wallet changes or links", () => {
    signedInAs("northlight");
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(manageLine()).toBeNull();
    expect(screen.queryByRole("link", { name: /add a wallet/i })).toBeNull();
    expect(
      document.querySelector('a[href^="/network/identity"]')
    ).not.toBeInTheDocument();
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
    expect(manageLine()).toBeNull();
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
    transactionsOn.mockReturnValue(true);
    rerender(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("link", { name: "Send" })).toBeInTheDocument();
  });
});

describe("UserPageWallets with the 6529 chain's wallet changes", () => {
  beforeEach(() => {
    mockChainWallets = null;
    jest.mocked(isChainIdentityEnabled).mockReturnValue(true);
    jest
      .mocked(useChainControlOf)
      .mockReturnValue(
        settled({ ...NORTH_CONTROL.control, decides: true }) as never
      );
    signedInAs("northlight");
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chainIdentity("northlight")) as never);
  });
  afterEach(() => {
    jest.mocked(isChainIdentityEnabled).mockReturnValue(false);
  });

  it("shows the balances for fees and $fake6529 for fees, as /network/identity did", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(useChainIdentityData).toHaveBeenLastCalledWith(north.primary);
    const balances = document.getElementById("chain-identity-summary");
    expect(balances).not.toBeNull();
    expect(balances).toHaveTextContent("Balances for fees");
    // The page shows the handle in its header: not again here.
    expect(balances).not.toHaveTextContent("northlight");
    // The identity page shows no identity ID, as before the move.
    expect(screen.queryByText("Identity ID")).not.toBeInTheDocument();
    expect(balances).not.toHaveTextContent(/0x[0-9a-f]{6}…/i);
    // Two decimals, and this wallet's balance from the read its row shows:
    // the card, the fee and the row agree.
    expect(balances).toHaveTextContent("5.00 $fake6529");
    expect(balances).toHaveTextContent("12,480.50 $fake6529");
    expect(balances).not.toHaveTextContent(/\b2(\.0+)? \$fake6529/);
    expect(screen.getByTestId("fees")).toBeInTheDocument();
    expect(mockFees).toMatchObject({
      wallet: north.primary,
      principalId: north.principalId,
      currencyAsset: OPS.currencyAsset,
      walletBalance: 12_480_500_000_000_000_000_000n,
      identityBalance: 5_000_000_000_000_000_000n,
      ruleVersion: 3,
    });
    expect(balances).toContainElement(screen.getByTestId("fees"));
    expect(screen.getAllByText("12,480.50")).toHaveLength(2);
  });

  it("waits for the fee settings before showing $fake6529 for fees", () => {
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...chainData(chainIdentity("northlight")),
      ops: waiting(),
    } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    expect(mockChainWallets?.["rejoinWaitMs"]).toBeNull();
    expect(
      document.querySelector('[data-own-tools-state="reading"]')
    ).toHaveTextContent("Reading the 6529 Network");
  });

  it("says the fee settings' read failed where the fees sit, with Try again", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...chainData(chainIdentity("northlight"), { refresh }),
      ops: failed(),
    } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    const state = document.querySelector('[data-own-tools-state="error"]');
    expect(state).toHaveTextContent(
      "Couldn't reach the 6529 Network, so you can't change your identity here right now."
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("gives Add a wallet and Leave the chain's wait before a wallet rejoins", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["rejoinWaitMs"]).toBe(OPS.rejoinWaitMs);
  });

  it("shows where a leave stands once a block holds it", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("followed")).not.toBeInTheDocument();
    const onIncluded = mockChainWallets?.["onIncluded"] as (
      txId: string,
      final: boolean
    ) => void;
    act(() => onIncluded("0xfeed", false));
    const followed = screen.getByTestId("followed");
    expect(followed).toHaveAttribute("data-tx", "0xfeed");
    expect(followed).toHaveAttribute("data-final", "false");
    expect(followed.closest("#chain-identity-included")).not.toBeNull();
  });

  it("refreshes the chain's reads after a wallet change or a fee move", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(chainIdentity("northlight"), { refresh }) as never
      );
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    act(() => (mockChainWallets?.["onChanged"] as () => void)());
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => (mockFees?.["onChanged"] as () => void)());
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("shows the requests to join beside Add a wallet, signed in with your wallet the chain has in no identity", () => {
    // The chain has two of the three wallets 6529.io lists.
    const full = chainIdentity("northlight");
    jest.mocked(useChainIdentityOf).mockReturnValue(
      settled({
        ...full,
        wallets: full.wallets.filter(
          (wallet) => wallet.toLowerCase() !== north.madeWallet.toLowerCase()
        ),
      }) as never
    );
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.madeWallet } as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.getByTestId("join-requests")).toBeInTheDocument();
    expect(mockJoins).toMatchObject({
      wallet: north.madeWallet,
      rejoinWaitMs: OPS.rejoinWaitMs,
    });
    // The wallets to connect instead, and no link: /network/identity
    // would only offer this wallet a new identity.
    expect(manageLine()).toHaveTextContent(
      "To add a wallet or leave this identity, connect one of northlight's wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
    expect(manageLine()?.querySelector("a")).toBeNull();
    // No fees: this wallet has no identity to pay from.
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    const onIncluded = mockJoins?.["onIncluded"] as (
      txId: string,
      final: boolean
    ) => void;
    act(() => onIncluded("0xbeef", true));
    expect(screen.getByTestId("followed")).toHaveAttribute("data-tx", "0xbeef");
  });

  it("holds the requests to join while a join it handed off may still go in", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue(settled(null) as never);
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    const onIncluded = mockJoins?.["onIncluded"] as (
      txId: string,
      final: boolean
    ) => void;
    act(() => onIncluded("0xbeef", false));
    expect(screen.getByTestId("followed")).toHaveAttribute("data-tx", "0xbeef");
    expect(screen.queryByTestId("join-requests")).not.toBeInTheDocument();
    expect(
      screen.getByText("You can create or join once this is final.")
    ).toBeInTheDocument();
  });

  it("offers the requests again once the join is final", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue(settled(null) as never);
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    const onIncluded = mockJoins?.["onIncluded"] as (
      txId: string,
      final: boolean
    ) => void;
    act(() => onIncluded("0xbeef", true));
    expect(screen.getByTestId("join-requests")).toBeInTheDocument();
    expect(
      screen.queryByText("You can create or join once this is final.")
    ).not.toBeInTheDocument();
  });

  it("signed in with a wallet 6529.io still lists under you that is in another identity on the chain: says so, and links to that identity's changes where /network/identity stays", () => {
    // The chain has the wallet in quietharbor's identity, not northlight's.
    const chain = madeWalletInQuietharbor();
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chain.northlight) as never);
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.madeWallet } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chain.quietharbor) as never);
    jest.mocked(useIdentityPageDecision).mockReturnValue(null);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(manageLine()).toHaveTextContent(
      `This wallet is in another identity on the 6529 Network. ${SWITCH_TO}`
    );
    expect(manageLine()?.textContent?.match(/6529 Network/g)).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: "Open this wallet's identity" })
    ).toHaveAttribute("href", "/network/identity#chain-identity-wallets");
    expect(screen.queryByTestId("chain-identity-wallets")).toBeNull();
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    expect(quiet.principalId).not.toBe(north.principalId);
  });

  it("never asks you to connect the wallet signed in, though a read at another height still lists it under northlight", () => {
    // northlight's read is from before the wallet moved; the wallet's own
    // read has it in quietharbor's identity.
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.madeWallet } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(madeWalletInQuietharbor().quietharbor) as never
      );
    jest.mocked(useIdentityPageDecision).mockReturnValue(null);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(manageLine()).toHaveTextContent(
      `This wallet is in another identity on the 6529 Network. ${SWITCH_TO}`
    );
    expect(manageLine()).not.toHaveTextContent("0x3c9e…71d4");
  });

  it("never links to /network/identity where it would open this page again", () => {
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.madeWallet } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chainIdentity("quietharbor")) as never);
    for (const decision of ["northlight", undefined]) {
      jest.mocked(useIdentityPageDecision).mockReturnValue(decision);
      const { unmount } = render(
        <UserPageWallets profile={apiIdentity("northlight")} />
      );
      expect(manageLine()).not.toBeNull();
      expect(
        document.querySelector('a[href^="/network/identity"]')
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("says the chain's reads for your wallet changes are coming, then that they failed, with Try again", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(undefined, { refresh }) as never);
    const { rerender } = render(
      <UserPageWallets profile={apiIdentity("northlight")} />
    );
    expect(
      document.querySelector('[data-own-tools-state="reading"]')
    ).toHaveTextContent("Reading the 6529 Network");
    expect(manageLine()).toBeNull();
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...chainData(undefined, { refresh }),
      identity: failed(),
    } as never);
    rerender(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(
      document.querySelector('[data-own-tools-state="error"]')
    ).toHaveTextContent(
      "Couldn't reach the 6529 Network, so you can't change your identity here right now."
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalled();
    expect(
      document.querySelector('a[href^="/network/identity"]')
    ).not.toBeInTheDocument();
  });

  it("shows no requests to join while the chain's answer for the wallet is read", () => {
    const full = chainIdentity("northlight");
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled({ ...full, wallets: [full.primary] }) as never);
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.madeWallet } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(undefined) as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("join-requests")).not.toBeInTheDocument();
    expect(
      document.querySelector('[data-own-tools-state="reading"]')
    ).not.toBeNull();
  });

  it("says your identity isn't on the chain yet and shows the requests to join, signed in with its wallet the chain has in no identity", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue(settled(null) as never);
    jest
      .mocked(useSeizeConnectContext)
      .mockReturnValue({ address: north.primary } as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    // A wallet in no identity: /network/identity stays, as its create page.
    jest.mocked(useIdentityPageDecision).mockReturnValue(null);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.getByTestId("join-requests")).toBeInTheDocument();
    expect(mockJoins).toMatchObject({ wallet: north.primary });
    expect(manageLine()).toHaveTextContent(
      "northlight isn't on the 6529 Network yet, and this wallet isn't in any identity there. With this wallet you can make a new identity there."
    );
    expect(
      screen.getByRole("link", { name: "Make a new identity" })
    ).toHaveAttribute("href", "/network/identity");
    expect(
      document.querySelectorAll('a[href^="/network/identity"]')
    ).toHaveLength(1);
  });

  it("waits for hydration and drops the owner tools when the profile changes", () => {
    const profile = apiIdentity("northlight");
    const hydrated = jest.mocked(useHasHydrated);
    hydrated.mockReturnValue(false);
    const { rerender } = render(<UserPageWallets profile={profile} />);
    hydrated.mockReturnValue(true);
    expect(useChainIdentityData).not.toHaveBeenCalled();
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();

    rerender(<UserPageWallets profile={profile} />);
    expect(screen.getByTestId("fees")).toBeInTheDocument();

    signedInAs("quietharbor");
    jest.mocked(useChainIdentityData).mockClear();
    rerender(<UserPageWallets profile={profile} />);
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    expect(useChainIdentityData).not.toHaveBeenCalled();
    expect(document.querySelector("[data-wallet-tag]")).toBeNull();
    expect(screen.getByText("Runs 2 validators")).toBeInTheDocument();
  });

  it("reads nothing for fees or joins on someone else's identity", () => {
    signedInAs("quietharbor");
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("fees")).not.toBeInTheDocument();
    expect(screen.queryByTestId("join-requests")).not.toBeInTheDocument();
    expect(document.getElementById("chain-identity-summary")).toBeNull();
    expect(useChainIdentityData).not.toHaveBeenCalled();
    expect(useIdentityPageDecision).not.toHaveBeenCalled();
    expect(useChainControlOf).toHaveBeenLastCalledWith(null);
  });

  const tagsOf = (wallet: string) =>
    [
      ...document
        .querySelector(`[data-wallet="${wallet}"] [data-badge]`)!
        .querySelectorAll("[data-wallet-tag]"),
    ].map((tag) => tag.textContent);

  it("tags This wallet and Long-standing on the Each wallet rows", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(useChainControlOf).toHaveBeenLastCalledWith(north.principalId);
    expect(tagsOf(north.primary)).toEqual(["This wallet", "Long-standing"]);
    expect(tagsOf(north.validatorWallet)).toEqual(["Long-standing"]);
    expect(tagsOf(north.madeWallet)).toEqual([]);
  });

  it("tells Add a wallet and Leave the policy read failed, when it did", () => {
    jest
      .mocked(useIdentityControl)
      .mockReturnValue({ data: undefined, isError: true } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["policyRead"]).toEqual({ status: "error" });
  });

  it("tells Add a wallet and Leave a later read failed, though an earlier one is still on screen", () => {
    jest
      .mocked(useIdentityControl)
      .mockReturnValue({ data: NORTH_CONTROL, isError: true } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["policyRead"]).toEqual({ status: "error" });
  });

  it("tells Add a wallet which wallets approve a new one alone, from the policy read", () => {
    jest
      .mocked(useIdentityControl)
      .mockReturnValue(settled(NORTH_CONTROL) as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(useIdentityControl).toHaveBeenLastCalledWith(north.principalId);
    expect(mockChainWallets?.["policyRead"]).toEqual({
      status: "read",
      inForce: true,
      joinsAlone: NORTH_CONTROL.joinsAlone,
      members: NORTH_CONTROL.policyMembers,
      waitingNames: [],
    });
  });

  it("tells Add a wallet and Leave when the policy read finds no policy in force", () => {
    jest
      .mocked(useIdentityControl)
      .mockReturnValue(
        settled({ ...NORTH_CONTROL, rulesInForce: false }) as never
      );
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["policyRead"]).toMatchObject({
      status: "read",
      inForce: false,
    });
  });

  it("tells Add a wallet the policy is still read while it is", () => {
    jest
      .mocked(useIdentityControl)
      .mockReturnValue({ data: undefined, isPending: true } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["policyRead"]).toEqual({ status: "reading" });
  });

  it("titles the wallet changes Add or remove wallets and leaves the tags of the listed wallets to their rows", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(mockChainWallets?.["compact"]).toEqual({
      heading: "Add or remove wallets",
      listedElsewhere: [north.primary, north.validatorWallet, north.madeWallet],
    });
    expect(mockChainWallets?.["wallet"]).toBe(north.primary);
  });

  it("puts the wallet changes in no card of the tab's own: they are one", () => {
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(
      screen
        .getByTestId("chain-identity-wallets")
        .closest(".tw-border-iron-800")
    ).toBeNull();
  });

  it("tags nothing and reads no control signed in with a wallet not the identity's", () => {
    jest.mocked(useSeizeConnectContext).mockReturnValue({
      address: "0xe7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7e7",
    } as never);
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(useChainControlOf).toHaveBeenLastCalledWith(null);
    expect(tagsOf(north.primary)).toEqual([]);
    expect(screen.queryByTestId("chain-identity-wallets")).toBeNull();
  });
});

describe("UserPageWallets when the holdings read stopped at its cap", () => {
  it("says at least, and never no NFTs, for a count from part of the chain", () => {
    signedInAs(null);
    const [primary, validatorWallet, made] = NORTH_HOLDINGS;
    jest
      .mocked(useWalletHoldings)
      .mockReturnValue(
        settled([
          { ...primary!, pieces: 20_000, works: 1, partial: true },
          { ...validatorWallet!, partial: true },
          made!,
        ]) as never
      );
    render(<UserPageWallets profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText(
        "At least 20,000 NFTs on the 6529 Network, from at least 1 work · 120 GOLD"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("No NFTs found in a partial check of the 6529 Network")
    ).toBeInTheDocument();
    // A full read still says it plainly.
    expect(screen.getByText("No NFTs on the 6529 Network")).toBeInTheDocument();
  });
});

describe("UserPageWallets when the chain couldn't be read", () => {
  it("puts no empty body under a wallet row it has no holdings for", () => {
    signedInAs(null);
    jest.mocked(useWalletHoldings).mockReturnValue({
      data: undefined,
      isPending: false,
      isSuccess: false,
      isError: true,
      refetch: jest.fn(),
    } as never);
    const { container } = render(
      <UserPageWallets profile={apiIdentity("northlight")} />
    );
    expect(container.querySelectorAll("[data-wallet]")).toHaveLength(3);
    expect(container.querySelector("[data-details]")).toBeNull();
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
