import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getAddress, type Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { ChainRatingLine } from "@/components/chain-identity/ChainIdentitySummary";
import { useChainIdentityData } from "@/components/chain-identity/useChainIdentityData";
import IdentityOwnTools from "@/components/user/identity-page/IdentityOwnTools";
import IdentityOwnToolsLazy from "@/components/user/identity-page/IdentityOwnToolsLazy";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import {
  HANDLE_SECTION,
  openOwnSection,
} from "@/components/user/identity-page/ownSections";
import {
  useChainIdentityOf,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import { isChainIdentityEnabled } from "@/lib/chain-identity/config";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  NORTH_VALIDATORS,
  apiIdentity,
  chainData,
  chainIdentity,
  failed,
  madeWalletInQuietharbor,
  north,
  settled,
  waiting,
} from "./identityPageTestFixture";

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
  isChainIdentityEnabled: jest.fn(() => true),
}));
jest.mock("next/navigation", () => ({
  useParams: () => ({ user: "northlight" }),
}));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: () => true,
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
}));
jest.mock("@/components/chain-identity/useChainIdentityData", () => ({
  useChainIdentityData: jest.fn(),
}));
// The details and the handle have their own tests; here they show what
// they are given.
let mockDetails: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainIdentityProfile", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockDetails = props;
    return <div data-testid="details" />;
  },
}));
let mockHandle: Record<string, unknown> | null = null;
jest.mock("@/components/chain-identity/ChainIdentityHandle", () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockHandle = props;
    return <div data-testid="handle" />;
  },
}));

const auth = jest.mocked(useAuth);
const setToast = jest.fn();

function signedIn(
  who: "northlight" | "quietharbor" | null,
  address: string | undefined = north.primary
) {
  auth.mockReturnValue({
    connectedProfile: who ? apiIdentity(who) : null,
    setToast,
  } as never);
  jest.mocked(useSeizeConnectContext).mockReturnValue({ address } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDetails = null;
  mockHandle = null;
  globalThis.history.replaceState(null, "", "/northlight");
  jest.mocked(isChainIdentityEnabled).mockReturnValue(true);
  jest
    .mocked(useChainIdentityOf)
    .mockReturnValue(settled(chainIdentity("northlight")) as never);
  jest
    .mocked(useIdentityValidators)
    .mockReturnValue(settled(NORTH_VALIDATORS) as never);
  jest
    .mocked(useChainIdentityData)
    .mockReturnValue(chainData(chainIdentity("northlight")) as never);
  signedIn("northlight");
});

describe("IdentityOwnTools on the Identity tab", () => {
  it("offers Edit your details and Change your handle, and shows the REP and NIC left to give", () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(useChainIdentityData).toHaveBeenLastCalledWith(north.primary);
    const details = screen.getByRole("button", { name: "Edit your details" });
    const handle = screen.getByRole("button", { name: "Change your handle" });
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(handle).toHaveAttribute("aria-expanded", "false");
    expect(details).toHaveAttribute("aria-haspopup", "dialog");
    expect(handle).toHaveAttribute("aria-haspopup", "dialog");
    // Closed until asked for.
    expect(screen.queryByTestId("details")).not.toBeInTheDocument();
    expect(screen.queryByTestId("handle")).not.toBeInTheDocument();
    const region = screen.getByRole("region", { name: "REP and NIC" });
    const rating = document.getElementById("chain-identity-rating");
    expect(rating?.tagName).toBe("DL");
    expect(region).toContainElement(rating);
    expect(region.previousElementSibling).toContainElement(details);
    expect(region.previousElementSibling).toContainElement(handle);
    expect(screen.queryByRole("heading", { name: "REP and NIC" })).toBeNull();
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(
      ["REP left to give", "NIC left to give"]
    );
    const values = screen.getAllByRole("definition");
    expect(values.map((value) => value.textContent)).toEqual([
      "Not known yet",
      "Not known yet",
    ]);
    const info = screen.getByRole("button", { name: "REP and NIC" });
    expect(region).toContainElement(info);
    expect(info.previousElementSibling).toBe(rating);
    fireEvent.focus(info);
    expect(screen.getByRole("tooltip")).toHaveTextContent("REP and NIC");
    expect(info).toHaveAccessibleDescription(
      "Your TDH is the most REP you can give across everyone, and the most NIC. Your TDH can't be read right now, so what is left isn't shown. To give REP or NIC, open the person's identity page."
    );
    fireEvent.keyDown(info, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("updates both amounts and the explanation when the network answers", () => {
    const data = chainData({
      ...chainIdentity("northlight"),
      level: { level: 134, tdh: "36551", tdhDay: 25 },
    });
    const read = jest.mocked(useChainIdentityData);
    read.mockReturnValue({ ...data, given: waiting() } as never);
    const profile = apiIdentity("northlight");
    const { rerender } = render(<IdentityOwnTools profile={profile} />);
    expect(screen.getAllByText("Not known yet")).toHaveLength(2);
    read.mockReturnValue(data as never);
    rerender(<IdentityOwnTools profile={profile} />);
    const remaining = screen.getAllByRole("definition");
    expect(remaining).toHaveLength(2);
    for (const value of remaining) {
      expect(value).toHaveTextContent(/^36,551$/);
    }
    read.mockReturnValue({
      ...data,
      given: settled({ rep: 1200n, nic: 400n }),
    } as never);
    rerender(<IdentityOwnTools profile={profile} />);
    const values = screen.getAllByRole("definition");
    expect(values[0]).toHaveTextContent("35,351 of 36,551");
    expect(values[1]).toHaveTextContent("36,151 of 36,551");
    const info = screen.getByRole("button", {
      name: "REP and NIC",
    });
    fireEvent.click(info);
    expect(info).toHaveAccessibleDescription(
      "Your TDH, 36,551, is the most REP you can give across everyone, and the most NIC. To give REP or NIC, open the person's identity page."
    );
    fireEvent.pointerDown(document.body);
    expect(info).toHaveAttribute("aria-expanded", "false");
  });

  it("shows zero for a spent allowance without reducing the other one", () => {
    const data = chainData({
      ...chainIdentity("northlight"),
      level: { level: 134, tdh: "5000", tdhDay: 25 },
    });
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...data,
      given: settled({ rep: 5500n, nic: 0n }),
    } as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    const region = screen.getByRole("region", { name: "REP and NIC" });
    const values = within(region).getAllByRole("definition");
    expect(values[0]).toHaveTextContent("0 of 5,000");
    expect(values[1]).toHaveTextContent(/^5,000$/);
  });

  it("keeps the localized labels and number format for each allowance", () => {
    render(
      <ChainRatingLine
        locale="de-DE"
        identity={{
          ...chainIdentity("northlight"),
          level: { level: 134, tdh: "36551", tdhDay: 25 },
        }}
        given={{ rep: 1200n, nic: 400n }}
      />
    );
    const region = screen.getByRole("region", { name: "REP und NIC" });
    const ratings = within(region);
    expect(ratings.getByText("Verbleibendes REP")).toBeVisible();
    expect(ratings.getByText("Verbleibendes NIC")).toBeVisible();
    const values = ratings.getAllByRole("definition");
    expect(values[0]).toHaveTextContent("35.351 von 36.551");
    expect(values[1]).toHaveTextContent("36.151 von 36.551");
  });

  it.each([
    [0n, 36871n, "36,871", "0 of 36,871"],
    [6871n, 0n, "30,000 of 36,871", "36,871"],
  ] as const)(
    "shows each total independently for %s REP and %s NIC given",
    (rep, nic, repText, nicText) => {
      jest.mocked(useChainIdentityData).mockReturnValue({
        ...chainData({
          ...chainIdentity("northlight"),
          level: { level: 47, tdh: "36871", tdhDay: 25 },
        }),
        given: settled({ rep, nic }),
      } as never);
      render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
      expect(
        screen.getAllByRole("definition").map((value) => value.textContent)
      ).toEqual([repText, nicText]);
    }
  );

  it("keeps the owner's amounts off a profile viewed through a proxy", () => {
    auth.mockReturnValue({
      connectedProfile: apiIdentity("northlight"),
      activeProfileProxy: { id: "proxy" },
    } as never);
    const proxy = chainIdentity("quietharbor");
    jest.mocked(useSeizeConnectContext).mockReturnValue({
      address: proxy.primary,
    } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(proxy) as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(document.querySelector("[data-own-tools-connect]")).toBeVisible();
    expect(document.getElementById("chain-identity-rating")).toBeNull();
  });

  it("opens and closes your details with the wallet signed in and this browser's key", async () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    const button = screen.getByRole("button", { name: "Edit your details" });
    fireEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: "Your details" });
    expect(dialog).toContainElement(screen.getByTestId("details"));
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "chain-identity-profile");
    expect(mockDetails).toMatchObject({
      embedded: true,
      wallet: north.primary,
      identity: expect.objectContaining({ principalId: north.principalId }),
      sessionKey: null,
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it.each(["Edit your details", "Change your handle"])(
    "returns focus to %s when Close hides its form",
    async (name) => {
      render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
      const toggle = screen.getByRole("button", { name });
      toggle.focus();
      fireEvent.click(toggle);
      const close = await screen.findByRole("button", { name: "Close" });
      fireEvent.click(close);
      await waitFor(() => expect(close).not.toBeVisible());
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      await waitFor(() => expect(toggle).toHaveFocus());
    }
  );

  it("shows an open toggle selected, as a chosen filter is, and a closed one as before", () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    const details = screen.getByRole("button", { name: "Edit your details" });
    const handle = screen.getByRole("button", { name: "Change your handle" });
    const closed = details.className;
    expect(handle.className).toBe(closed);
    fireEvent.click(details);
    expect(details.className).toBe(
      getButtonClasses({ variant: "filterSelected", size: "sm" })
    );
    expect(details.className).not.toBe(closed);
    expect(handle.className).toBe(closed);
    fireEvent.click(details);
    expect(details.className).toBe(closed);
  });

  it("opens the handle with the identity's handle and its claim", () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    fireEvent.click(screen.getByRole("button", { name: "Change your handle" }));
    expect(screen.getByTestId("handle")).toBeInTheDocument();
    expect(mockHandle).toMatchObject({
      embedded: true,
      wallet: north.primary,
      principalId: north.principalId,
      currentHandle: "northlight",
      claim: null,
    });
  });

  it("says Claim a handle while the identity has none", () => {
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData({ ...chainIdentity("northlight"), handle: null }) as never
      );
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(
      screen.getByRole("button", { name: "Claim a handle" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Change your handle" })
    ).not.toBeInTheDocument();
  });

  it("refreshes the chain's reads after a change", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(chainIdentity("northlight"), { refresh }) as never
      );
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit your details" }));
    act(() => (mockDetails?.["onChanged"] as () => void)());
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(setToast).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Your details" })).toBeVisible();
  });

  it.each([true, false])(
    "closes the details editor and shows the profile toast after a save (final: %s)",
    async (final) => {
      render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
      const toggle = screen.getByRole("button", { name: "Edit your details" });
      toggle.focus();
      fireEvent.click(toggle);
      const dialog = await screen.findByRole("dialog", {
        name: "Your details",
      });
      act(() => (mockDetails?.["onSaved"] as (final: boolean) => void)(final));
      await waitFor(() => expect(dialog).not.toBeVisible());
      await waitFor(() => expect(toggle).toHaveFocus());
      expect(setToast).toHaveBeenCalledTimes(1);
      expect(setToast).toHaveBeenCalledWith({
        type: "success",
        title: "Profile updated.",
        description: final ? undefined : "Final in a few minutes.",
      });
    }
  );

  it("focuses the rating region when a link targets the remaining amounts", () => {
    globalThis.history.replaceState(
      null,
      "",
      "/northlight#chain-identity-rating"
    );
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("region", { name: "REP and NIC" })).toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("opens a linked editor without scrolling the page behind it", async () => {
    globalThis.history.replaceState(
      null,
      "",
      "/northlight#chain-identity-handle"
    );
    const scroll = jest.spyOn(Element.prototype, "scrollIntoView");
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    const dialog = await screen.findByRole("dialog", { name: "Handle" });
    expect(dialog).toContainElement(screen.getByTestId("handle"));
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  });

  it("opens the handle when the header's link asks, on the tab already shown", async () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit your details" }));
    act(() => openOwnSection(HANDLE_SECTION));
    expect(screen.getByTestId("handle")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByTestId("details")).not.toBeVisible()
    );
  });

  it("closes what was open once the tab is left", () => {
    const { unmount } = render(
      <IdentityOwnTools profile={apiIdentity("northlight")} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit your details" }));
    unmount();
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(screen.queryByTestId("details")).not.toBeInTheDocument();
  });

  it("loads on your own identity, after hydration", async () => {
    render(<IdentityOwnToolsLazy profile={apiIdentity("northlight")} />);
    expect(
      await screen.findByRole("button", { name: "Edit your details" })
    ).toBeInTheDocument();
  });

  it("loads nothing and reads nothing on someone else's identity", async () => {
    signedIn("quietharbor");
    const { container } = render(
      <IdentityOwnToolsLazy profile={apiIdentity("northlight")} />
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container).toBeEmptyDOMElement();
    expect(useChainIdentityData).not.toHaveBeenCalled();
  });

  it("shows nothing signed out", () => {
    signedIn(null, undefined);
    const { container } = render(
      <IdentityOwnTools profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("names northlight's wallets to connect, signed in with a wallet the chain has in another identity", () => {
    const chain = madeWalletInQuietharbor();
    signedIn("northlight", north.madeWallet);
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chain.northlight) as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(chainData(chain.quietharbor) as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(
      document.querySelector("[data-own-tools-connect]")
    ).toHaveTextContent(
      "To change northlight's details or handle, connect one of its wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
    expect(
      screen.queryByRole("button", { name: "Edit your details" })
    ).not.toBeInTheDocument();
  });

  it("leaves out the wallet signed in, though a read at another height still lists it under northlight", () => {
    signedIn("northlight", north.madeWallet);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(madeWalletInQuietharbor().quietharbor) as never
      );
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(
      document.querySelector("[data-own-tools-connect]")
    ).toHaveTextContent(
      "To change northlight's details or handle, connect one of its wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
  });

  it("names northlight's wallets to connect, signed in with a wallet the chain has in no identity", () => {
    const chain = madeWalletInQuietharbor();
    signedIn("northlight", north.madeWallet);
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue(settled(chain.northlight) as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(
      document.querySelector("[data-own-tools-connect]")
    ).toHaveTextContent(
      "To change northlight's details or handle, connect one of its wallets on the 6529 Network: 0x5eed…a1b2, 0xa1c4…9f02."
    );
  });

  it("names no wallets while northlight isn't on the chain: none of them can make changes there", () => {
    signedIn("northlight", north.madeWallet);
    jest.mocked(useChainIdentityOf).mockReturnValue(settled(null) as never);
    jest.mocked(useChainIdentityData).mockReturnValue(chainData(null) as never);
    const { container } = render(
      <IdentityOwnTools profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("names the wallet that signs its changes", () => {
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(
      document.querySelector(
        `[data-signing-wallet="${north.primary.toLowerCase()}"]`
      )
    ).toHaveTextContent("Signs with 0x5eed…a1b2");
  });

  it("names the signing wallet in lower case when the wallet reports its checksum case", () => {
    signedIn("northlight", getAddress(north.primary));
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    const line = document.querySelector("[data-signing-wallet]");
    expect(line).toHaveAttribute(
      "data-signing-wallet",
      north.primary.toLowerCase()
    );
    expect(line).toHaveTextContent("Signs with 0x5eed…a1b2");
  });

  it("says the chain's reads for your changes are coming, in their place", () => {
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...chainData(chainIdentity("northlight")),
      identity: waiting(),
    } as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading the 6529 Network"
    );
    expect(
      screen.queryByRole("button", { name: "Edit your details" })
    ).not.toBeInTheDocument();
  });

  it("says the read failed, with Try again, when the identity's read did", () => {
    const refresh = jest.fn(() => Promise.resolve());
    const refetch = jest.fn();
    jest
      .mocked(useChainIdentityOf)
      .mockReturnValue({ ...failed(), refetch } as never);
    jest
      .mocked(useChainIdentityData)
      .mockReturnValue(
        chainData(chainIdentity("northlight"), { refresh }) as never
      );
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't reach the 6529 Network, so you can't change your identity here right now."
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("says the chain is slow to answer once a try failed, with Try again at once", () => {
    const refresh = jest.fn(() => Promise.resolve());
    jest.mocked(useChainIdentityData).mockReturnValue({
      ...chainData(chainIdentity("northlight"), { refresh }),
      identity: { ...waiting(), failureCount: 1 },
    } as never);
    render(<IdentityOwnTools profile={apiIdentity("northlight")} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "The 6529 Network is slow to answer. Still trying…"
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit your details" })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("reads the chain again when it opens after a read that failed elsewhere, rather than showing that failure", async () => {
    const data = jest.requireActual(
      "@/components/chain-identity/useChainIdentityData"
    );
    jest
      .mocked(useChainIdentityData)
      .mockImplementation(data.useChainIdentityData);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const byWallet = jest
      .spyOn(chainGateway, "getIdentityByWallet")
      .mockRejectedValueOnce(new Error("gateway down"))
      // The read made when the tab opens doesn't answer yet.
      .mockReturnValue(new Promise(() => undefined) as never);
    const ops = jest
      .spyOn(chainGateway, "getOps")
      .mockReturnValue(new Promise(() => undefined) as never);
    const status = jest
      .spyOn(chainGateway, "getStatus")
      .mockReturnValue(new Promise(() => undefined) as never);
    try {
      // The wallet's read failed on another page, as on /network/identity.
      await client.prefetchQuery(
        data.chainIdentityByWalletQuery(north.primary as Hex)
      );
      expect(byWallet).toHaveBeenCalledTimes(1);
      render(
        <QueryClientProvider client={client}>
          <IdentityOwnTools profile={apiIdentity("northlight")} />
        </QueryClientProvider>
      );
      await waitFor(() => expect(byWallet).toHaveBeenCalledTimes(2));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Reading the 6529 Network"
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } finally {
      byWallet.mockRestore();
      ops.mockRestore();
      status.mockRestore();
      client.clear();
    }
  });

  it("shows nothing before the switch-on", () => {
    jest.mocked(isChainIdentityEnabled).mockReturnValue(false);
    const { container } = render(
      <IdentityOwnTools profile={apiIdentity("northlight")} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
