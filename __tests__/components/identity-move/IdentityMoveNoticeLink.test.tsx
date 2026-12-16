import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useQueryClient } from "@tanstack/react-query";
import IdentityMoveNotice from "@/components/identity-move/IdentityMoveNotice";
import { useIdentityPageDecisionState } from "@/components/chain-identity/useIdentityPageHandle";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { IDENTITY_WALLET } from "../../lib/chain-identity/joinFixture";
import {
  SIGNED_IN,
  STALE,
  STALE_PRIMARY,
} from "../../lib/chain-identity/signedInFixture";

// Made-up identities; they are no one's.
const NORTH = {
  handle: "northlight",
  consolidation_key: "0x5eed-0xa1c4",
} as ApiIdentity;
const QUIET = {
  handle: "quietharbor",
  consolidation_key: "0x9d41-0x47c0",
} as ApiIdentity;

let mockConnected: ApiIdentity | null = NORTH;

jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useIdentityMovePhase: () => "moved",
  useChainIdentityActive: () => true,
}));
jest.mock("@/lib/identity-move/schedule", () => ({
  ...jest.requireActual("@/lib/identity-move/schedule"),
  getIdentityFreezeAtMs: () => Date.UTC(2026, 10, 29),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: mockConnected }),
}));
jest.mock("@/components/chain-identity/useIdentityPageHandle", () => ({
  useIdentityPageDecisionState: jest.fn(),
}));
// For the decision itself: the wallet connected, and the chain's reads.
const mockWallet = IDENTITY_WALLET;
jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useAccount: () => ({ address: mockWallet, status: "connected" }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockWallet }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByWallet: jest.fn() },
}));

const decision = jest.mocked(useIdentityPageDecisionState);
/** The route's decision: a handle to open, null to stay, or undefined. */
const decides = (handle: string | null | undefined, walletOnChain = false) =>
  decision.mockReturnValue({
    decision: handle,
    walletOnChain,
    slow: false,
    retry: jest.fn(),
  });
const byWallet = jest.mocked(chainGateway.getIdentityByWallet);
const LINK = "Your identity on the 6529 Network";
const WALLET_LINK = "This wallet's identity on the 6529 Network";

const notice = () => screen.getByTestId("identity-move-notice");

beforeEach(() => {
  mockConnected = NORTH;
  decision.mockReset();
  byWallet.mockReset();
});

describe("IdentityMoveNotice on your own page, with the page's own decision", () => {
  // Made-up identity on the chain for the fixture's wallet; it is no one's.
  const ON_CHAIN = {
    principalId: `0x${"0a".repeat(32)}`,
    kind: "identity",
    status: "active",
    handle: "tester_one",
    anchor: IDENTITY_WALLET,
    primary: IDENTITY_WALLET,
    wallets: [IDENTITY_WALLET],
    profile: null,
  };
  /** Try again: reads the chain again, as the page's own button does. */
  function TryAgain() {
    const queryClient = useQueryClient();
    return (
      <button
        type="button"
        onClick={() =>
          void queryClient.invalidateQueries({
            queryKey: [QueryKey.CHAIN_IDENTITY],
          })
        }
      >
        Try again
      </button>
    );
  }

  beforeEach(() => {
    mockConnected = SIGNED_IN;
    decision.mockImplementation(
      jest.requireActual("@/components/chain-identity/useIdentityPageHandle")
        .useIdentityPageDecisionState
    );
  });

  it("stops linking to /network/identity once a failed read works: that page would open this one again", async () => {
    byWallet.mockRejectedValue(new Error("gateway down"));
    render(
      <>
        <IdentityMoveNotice profile={SIGNED_IN} />
        <TryAgain />
      </>
    );
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    byWallet.mockResolvedValue(ON_CHAIN as never);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(notice()).toHaveTextContent(
        "Change yours here, on your identity's tabs."
      )
    );
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("stops linking to /network/identity once the identity page's own failed read works", async () => {
    // The wallet's read works, then the identity page's own read fails.
    byWallet
      .mockResolvedValueOnce(ON_CHAIN as never)
      .mockRejectedValue(new Error("gateway down"));
    render(
      <>
        <IdentityMoveNotice profile={SIGNED_IN} />
        <TryAgain />
      </>
    );
    // A missing link fails as a value, not as a throw.
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: LINK })?.getAttribute("href")
      ).toBe("/network/identity")
    );
    expect(byWallet).toHaveBeenCalledTimes(2);
    byWallet.mockResolvedValue(ON_CHAIN as never);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(notice()).toHaveTextContent(
        "Change yours here, on your identity's tabs."
      )
    );
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("links to this wallet's identity when the chain has the wallet in another identity than the page's", async () => {
    // 6529.io still lists the wallet under old_name; on the chain, old_name's
    // identity is another one, by its primary wallet.
    mockConnected = STALE;
    byWallet.mockImplementation(
      async (wallet) =>
        (wallet.toLowerCase() === STALE_PRIMARY
          ? { ...ON_CHAIN, principalId: `0x${"0b".repeat(32)}` }
          : ON_CHAIN) as never
    );
    render(<IdentityMoveNotice profile={STALE} />);
    // A missing link fails as a value, not as a throw.
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: WALLET_LINK })?.getAttribute("href")
      ).toBe("/network/identity")
    );
    expect(notice()).toHaveTextContent(
      "Change yours there, through this site."
    );
  });
});

describe("IdentityMoveNotice's link to /network/identity on an identity page", () => {
  it("leaves the link out on your own page while /network/identity would open it again, and says your changes are here", async () => {
    decides("northlight");
    render(<IdentityMoveNotice profile={NORTH} />);
    await waitFor(() =>
      expect(notice()).toHaveTextContent(
        "Identities, handles, ratings, consolidations and delegations are on the 6529 Network. Change yours here, on your identity's tabs."
      )
    );
    expect(notice()).not.toHaveTextContent("Change yours there");
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("leaves the link out on your own page while that is still decided, and says your changes are here", async () => {
    decides(undefined);
    render(<IdentityMoveNotice profile={NORTH} />);
    await waitFor(() => expect(decision).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
    expect(notice()).toHaveTextContent(
      "Change yours here, on your identity's tabs."
    );
  });

  it("links on your own page once /network/identity stays: your identity isn't on the chain", async () => {
    decides(null);
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(notice()).toHaveTextContent(
      "Change yours there, through this site."
    );
  });

  it("names the link for this wallet's identity once /network/identity stays for a wallet the chain has in another identity", async () => {
    decides(null, true);
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(
      await screen.findByRole("link", { name: WALLET_LINK })
    ).toHaveAttribute("href", "/network/identity");
    expect(screen.queryByRole("link", { name: LINK })).not.toBeInTheDocument();
  });

  it("links on someone else's page, to yours, and decides nothing there", async () => {
    mockConnected = QUIET;
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(decision).not.toHaveBeenCalled();
  });

  it("links signed out", async () => {
    mockConnected = null;
    render(<IdentityMoveNotice profile={NORTH} />);
    expect(await screen.findByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
    expect(decision).not.toHaveBeenCalled();
  });

  it("links as before away from an identity page", () => {
    render(<IdentityMoveNotice />);
    expect(screen.getByRole("link", { name: LINK })).toHaveAttribute(
      "href",
      "/network/identity"
    );
  });
});
