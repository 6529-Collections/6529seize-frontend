import { render, screen, within } from "@testing-library/react";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { useChainIdentityData } from "@/components/chain-identity/useChainIdentityData";
import UserPageControl from "@/components/user/identity-page/UserPageControl";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import {
  useChainIdentityOf,
  useIdentityControl,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_CONTROL,
  NORTH_VALIDATORS,
  apiIdentity,
  chainData,
  chainIdentity,
  madeWalletInQuietharbor,
  north,
  settled,
} from "./identityPageTestFixture";

// Render the lazy section synchronously in the owner tests.
jest.mock("@/components/user/identity-page/OwnTabToolsLazy", () => ({
  OwnControlChanges: jest.requireActual<
    typeof import("@/components/user/identity-page/OwnControlChanges")
  >("@/components/user/identity-page/OwnControlChanges").default,
}));
jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({ address: undefined })),
}));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => true,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  ...jest.requireActual("@/lib/chain-identity/config"),
  isChainIdentityEnabled: jest.fn(() => false),
}));
jest.mock("@/components/chain-identity/useChainIdentityData", () => ({
  useChainIdentityData: jest.fn(),
}));
// This browser's key has its own tests; here it shows what it is given,
// with the line it shows under its heading.
let mockSession: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainIdentitySession", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockSession = props;
    return (
      <section id="chain-identity-session" data-testid="session">
        {props["note"] as React.ReactNode}
      </section>
    );
  },
}));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: () => true,
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
  useIdentityControl: jest.fn(),
}));

const auth = jest.mocked(useAuth);
const control = jest.mocked(useIdentityControl);

beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  control.mockReturnValue(settled(NORTH_CONTROL) as never);
  mockSession = null;
  jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
  jest
    .mocked(useSeizeConnectContext)
    .mockReturnValue({ address: undefined } as never);
  jest.mocked(isChainIdentityEnabled).mockReturnValue(false);
});

describe("UserPageControl", () => {
  it("shows your own signing rules, recovery, devices and Auto-approve, read-only", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(control).toHaveBeenLastCalledWith(north.principalId);
    expect(
      screen.getByText("Not merged into another identity")
    ).toBeInTheDocument();
    // The fixture's rule: any one of its two wallets signs.
    expect(screen.getByText("Any one of 2 wallets signs")).toBeInTheDocument();
    // Under the policy, seniority changes no wallet: no such line.
    expect(
      screen.queryByText("Wallets that can change your wallets")
    ).not.toBeInTheDocument();
    expect(screen.queryByText("2 of 3 wallets")).not.toBeInTheDocument();
    expect(screen.getByText("Set")).toBeInTheDocument();
    expect(screen.getByText("2 devices act for you")).toBeInTheDocument();
    expect(screen.getByText("On for 1 of 2 devices")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.getByText("Recovery contacts for the identity")
    ).toBeInTheDocument();
  });

  it("names the wallets that can change your wallets while no policy is in force", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        control: {
          ...NORTH_CONTROL.control!,
          decides: true,
          policyInForce: false,
        },
        rules: null,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("Wallets that can change your wallets")
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 3 wallets")).toBeInTheDocument();
    // The next row says who changes your wallets, so this one says only
    // that there are no rules.
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(
      screen.queryByText("None: any one of your wallets signs alone")
    ).not.toBeInTheDocument();
  });

  it("says any one wallet signs alone where neither rules nor the wallets' standing decide", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        control: {
          ...NORTH_CONTROL.control!,
          controlRule: false,
          decides: false,
          policyInForce: false,
        },
        rules: null,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("None: any one of your wallets signs alone")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Wallets that can change your wallets")
    ).not.toBeInTheDocument();
  });

  it.each([
    [{ kind: "all", n: 3 }, "3 wallets sign together"],
    [{ kind: "atLeast", k: 2, n: 3 }, "2 of 3 wallets sign"],
    [{ kind: "any", n: 2 }, "Any one of 2 wallets signs"],
    [{ kind: "all", n: 1 }, "1 wallet signs"],
    [{ kind: "other" }, "Set; see them in the validator app"],
  ])("words the signing rule %j as %s", (signing, words) => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({
        ...NORTH_CONTROL,
        rules: { signing, recovery: false },
        devices: 1,
        autoApprove: 1,
      }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.getByText(words)).toBeInTheDocument();
    expect(screen.getByText("On for 1 of 1 device")).toBeInTheDocument();
  });

  it("says the devices couldn't be read when only that read failed, and keeps the signing rules", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
    } as never);
    control.mockReturnValue(
      settled({ ...NORTH_CONTROL, devices: null, autoApprove: null }) as never
    );
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.getByText("Any one of 2 wallets signs")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This page couldn't read your devices or their Auto-approve. It asks again in a moment."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("Auto-approve")).not.toBeInTheDocument();
    expect(
      screen.queryByText((text) => text.includes("signing rules"))
    ).not.toBeInTheDocument();
  });

  it("shows a visitor only whether the identity is merged, and reads no control", () => {
    auth.mockReturnValue({ connectedProfile: null } as never);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(control).toHaveBeenLastCalledWith(null);
    expect(useChainIdentityData).not.toHaveBeenCalled();
    expect(
      screen.getByText("Not merged into another identity")
    ).toBeInTheDocument();
    expect(screen.queryByText("Signing rules")).not.toBeInTheDocument();
    expect(screen.queryByText("Recovery code")).not.toBeInTheDocument();
    expect(screen.queryByText(/Recovery contacts/)).not.toBeInTheDocument();
    expect(document.querySelectorAll("[data-coming]")).toHaveLength(1);
    expect(screen.getByText("Groups")).toBeInTheDocument();
  });
});

describe("UserPageControl with your identity's changes from /network/identity", () => {
  beforeEach(() => {
    jest.mocked(isChainIdentityEnabled).mockReturnValue(true);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chainIdentity("northlight")) as never);
  });

  const signedInWith = (address: string | undefined, who = "northlight") => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity(who as "northlight" | "quietharbor"),
    } as never);
    jest.mocked(useSeizeConnectContext).mockReturnValue({ address } as never);
  };

  it("puts this browser's key and the delegations beside the devices, signed in with one of your wallets", () => {
    signedInWith(north.primary);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(useChainIdentityData).toHaveBeenLastCalledWith(north.primary);
    expect(screen.getByTestId("session")).toBeInTheDocument();
    expect(mockSession).toMatchObject({
      wallet: north.primary,
      principalId: north.principalId,
      sessionKey: null,
      pendingKey: null,
    });
    const delegations = document.getElementById("chain-identity-delegations");
    expect(delegations).not.toBeNull();
    expect(
      within(delegations!).getByRole("heading", { name: "Delegations" })
    ).toBeInTheDocument();
    expect(
      within(delegations!).getByRole("link", { name: /Delegation Center/ })
    ).toHaveAttribute("href", "/safe-collecting");
    const comingRows = document.querySelectorAll("[data-coming]");
    expect(comingRows).toHaveLength(2);
    expect(comingRows[0]).toHaveTextContent("Groups");
    expect(comingRows[1]).toHaveTextContent(
      "Recovery contacts for the identity"
    );
    expect(
      screen.getByTestId("session").compareDocumentPosition(delegations!) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      delegations!.compareDocumentPosition(comingRows[0]!) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // The key and the delegations come after the rules and the devices.
    const devices = screen.getByText("2 devices act for you");
    expect(
      devices.compareDocumentPosition(screen.getByTestId("session")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("names the wallet that signs this browser's key, and says where it is while the chain's reads come", () => {
    signedInWith(north.primary);
    const { unmount } = render(
      <UserPageControl profile={apiIdentity("northlight")} />
    );
    expect(document.querySelector("[data-signing-wallet]")).toHaveTextContent(
      "Signs with 0x5eed…a1b2"
    );
    // Inside the key's card, under its heading: not between two cards.
    expect(
      screen.getByTestId("session").querySelectorAll("[data-signing-wallet]")
    ).toHaveLength(1);
    expect(document.querySelectorAll("[data-signing-wallet]")).toHaveLength(1);
    unmount();
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(undefined) as never);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
    expect(
      document.querySelector('[data-own-tools-state="reading"]')
    ).toHaveTextContent("Reading the 6529 Network");
  });

  it("says where the rules change, with no link back to /network/identity", () => {
    signedInWith(north.primary);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(
      screen.getByText("You change them in the validator app.")
    ).toBeInTheDocument();
    for (const link of screen.queryAllByRole("link")) {
      expect(link.getAttribute("href")).not.toMatch(/^\/network\/identity/);
    }
  });

  it("refreshes the chain's reads when the key changes", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(chainIdentity("northlight"), { refresh }) as never
      );
    signedInWith(north.primary);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    (mockSession?.["onChanged"] as () => void)();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("offers no key on someone else's identity", () => {
    signedInWith(north.primary, "quietharbor");
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
    expect(document.getElementById("chain-identity-delegations")).toBeNull();
  });

  it("offers no key signed in with a wallet the chain has in another identity, and names northlight's wallets to connect", () => {
    const chain = madeWalletInQuietharbor();
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chain.northlight) as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chain.quietharbor) as never);
    signedInWith(north.madeWallet);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
    expect(
      document.querySelector("[data-own-tools-connect]")
    ).toHaveTextContent(
      "To give this browser a key, connect one of northlight's wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
  });

  it("names northlight's wallets to connect, signed in with a wallet the chain has in no identity", () => {
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(madeWalletInQuietharbor().northlight) as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    signedInWith(north.madeWallet);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
    expect(
      document.querySelector("[data-own-tools-connect]")
    ).toHaveTextContent(
      "To give this browser a key, connect one of northlight's wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
  });

  it("offers no key signed out of a wallet, or before the switch-on", () => {
    signedInWith(undefined);
    const { unmount } = render(
      <UserPageControl profile={apiIdentity("northlight")} />
    );
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
    unmount();
    jest.mocked(isChainIdentityEnabled).mockReturnValue(false);
    signedInWith(north.primary);
    render(<UserPageControl profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("session")).not.toBeInTheDocument();
  });
});
