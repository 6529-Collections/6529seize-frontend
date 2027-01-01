import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Hex } from "viem";
import NetworkIdentityRoute from "@/components/chain-identity/NetworkIdentityRoute";
import {
  chainIdentityByWalletQuery,
  readChainIdentityAgain,
} from "@/components/chain-identity/useChainIdentityData";
import { useIdentityPageDecision } from "@/components/chain-identity/useIdentityPageHandle";
import {
  chainIdentityOfQuery,
  walletsOf,
} from "@/components/user/identity-page/useIdentityChain";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  SIGNED_IN,
  STALE,
  STALE_PRIMARY,
  SWITCHED_WALLET,
  signedInAs,
} from "../../lib/chain-identity/signedInFixture";
import { IDENTITY_WALLET } from "../../lib/chain-identity/joinFixture";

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
/** Another made-up identity on the chain, by another wallet. */
const ELSEWHERE = {
  ...ON_CHAIN,
  principalId: `0x${"0b".repeat(32)}`,
  handle: "old_name",
  anchor: STALE_PRIMARY,
  primary: STALE_PRIMARY,
  wallets: [STALE_PRIMARY],
};

let mockAddress: string | undefined = IDENTITY_WALLET;
/** The wallet library's state; "connected" with an address, by default. */
let mockStatus: string | null = null;
/** The wallet signed in to 6529.io. */
let mockSignedIn: string | undefined = IDENTITY_WALLET;
let mockActive = true;
let mockAuth: Record<string, unknown> = {};
const mockReplace = jest.fn();

jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useAccount: () => ({
    address: mockAddress,
    status: mockStatus ?? (mockAddress ? "connected" : "disconnected"),
  }),
}));
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => mockActive,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockSignedIn }),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    // Both reads use the same wallet fixture. The finalized read keeps
    // the gateway envelope, including the height that served the data.
    getIdentityByWalletFinalized: async (wallet: Hex, signal?: AbortSignal) => {
      const data = await byWallet(wallet, signal);
      return data ? { read: { height: 123 }, data } : null;
    },
  },
}));
// The page that stays has its own tests. Here it stands in with one change
// that puts the wallet's identity on the chain, as a create or a join does,
// and its Try again.
jest.mock("@/components/chain-identity/ChainIdentityPage", () => {
  const { useQueryClient } = jest.requireActual("@tanstack/react-query");
  const { QueryKey } = jest.requireActual(
    "@/components/react-query-wrapper/query-keys"
  );
  const { readChainIdentityAgain } = jest.requireActual(
    "@/components/chain-identity/useChainIdentityData"
  );
  return {
    __esModule: true,
    default: function CreatePage() {
      const queryClient = useQueryClient();
      return (
        <main data-testid="create-page">
          <button
            type="button"
            onClick={() =>
              void queryClient.invalidateQueries({
                queryKey: [QueryKey.CHAIN_IDENTITY],
              })
            }
          >
            Change made
          </button>
          <button
            type="button"
            onClick={() => void readChainIdentityAgain(queryClient)}
          >
            Try again
          </button>
        </main>
      );
    },
  };
});

const byWallet = jest.mocked(chainGateway.getIdentityByWallet);

/** Lets the reads answer and the page decide. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const setHash = (hash: string) => {
  globalThis.history.replaceState(null, "", `/network/identity${hash}`);
};

beforeEach(() => {
  mockAddress = IDENTITY_WALLET;
  mockStatus = null;
  mockSignedIn = IDENTITY_WALLET;
  mockActive = true;
  mockAuth = signedInAs(SIGNED_IN);
  mockReplace.mockReset();
  byWallet.mockReset();
  byWallet.mockResolvedValue(ON_CHAIN as never);
  setHash("");
});

describe("/network/identity", () => {
  it("opens your identity page when your wallet's identity is on the chain", async () => {
    render(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/tester_one")
    );
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(byWallet).toHaveBeenCalledWith(
      IDENTITY_WALLET.toLowerCase(),
      expect.anything()
    );
    // Until the identity page opens, a line says so, not the create page.
    expect(screen.getByRole("status")).toHaveTextContent(
      "Opening your identity page"
    );
    expect(screen.queryByTestId("create-page")).not.toBeInTheDocument();
  });

  it.each([
    ["#chain-identity-wallets", "/tester_one/wallets#chain-identity-wallets"],
    ["#chain-identity-fees", "/tester_one/wallets#chain-identity-fees"],
    ["#chain-identity-summary", "/tester_one/wallets#chain-identity-summary"],
    ["#chain-identity-session", "/tester_one/control#chain-identity-session"],
    [
      "#chain-identity-delegations",
      "/tester_one/control#chain-identity-delegations",
    ],
    ["#chain-identity-handle", "/tester_one#chain-identity-handle"],
    ["#chain-identity-profile", "/tester_one#chain-identity-profile"],
    ["#chain-identity-rating", "/tester_one#chain-identity-rating"],
    ["#chain-identity-create", "/tester_one"],
  ])("takes the link's %s to %s", async (hash, target) => {
    setHash(hash);
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(target));
  });

  it("stays as the create page for a wallet with no identity on the chain", async () => {
    byWallet.mockResolvedValue(null as never);
    render(<NetworkIdentityRoute />);
    expect(await screen.findByTestId("create-page")).toBeInTheDocument();
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays after a create or a join made on it: the change keeps its record", async () => {
    byWallet.mockResolvedValue(null as never);
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalledTimes(1));
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
    byWallet.mockResolvedValue(ON_CHAIN as never);
    fireEvent.click(screen.getByRole("button", { name: "Change made" }));
    await waitFor(() => expect(byWallet).toHaveBeenCalledTimes(2));
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("with no wallet connected, opens the identity page of the wallet signed in to 6529.io", async () => {
    mockAddress = undefined;
    render(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/tester_one")
    );
    expect(byWallet).toHaveBeenCalledWith(
      IDENTITY_WALLET.toLowerCase(),
      expect.anything()
    );
  });

  it("takes the connected wallet over the one signed in to 6529.io, as the page's changes do", async () => {
    mockAddress = SWITCHED_WALLET;
    render(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(byWallet).toHaveBeenCalledWith(SWITCHED_WALLET, expect.anything())
    );
    await settle();
    expect(byWallet).not.toHaveBeenCalledWith(
      IDENTITY_WALLET.toLowerCase(),
      expect.anything()
    );
  });

  it("waits while the wallet reconnects: which wallet it is isn't known yet, so only the reading line shows", async () => {
    mockAddress = undefined;
    mockStatus = "reconnecting";
    render(<NetworkIdentityRoute />);
    await settle();
    expect(byWallet).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByTestId("create-page")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading the 6529 Network…"
    );
  });

  it("stays when the identity 6529.io groups the wallet under isn't the wallet's identity on the chain: it left it there", async () => {
    // 6529.io still lists the wallet under old_name, whose page shows the
    // identity of its primary wallet; the chain has the wallet in another.
    mockAuth = signedInAs(STALE);
    byWallet.mockImplementation(
      async (wallet) =>
        (wallet.toLowerCase() === STALE_PRIMARY ? ELSEWHERE : ON_CHAIN) as never
    );
    render(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(byWallet).toHaveBeenCalledWith(STALE_PRIMARY, expect.anything())
    );
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("opens the identity page when the identity it shows on the chain is the wallet's own", async () => {
    mockAuth = signedInAs(STALE);
    byWallet.mockResolvedValue(ON_CHAIN as never);
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/old_name"));
  });

  it("shows only the reading line, never the page, while 6529.io's signed-in identity is read", async () => {
    mockAuth = signedInAs(null, { fetchingProfile: true });
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    await settle();
    expect(screen.queryByTestId("create-page")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading the 6529 Network…"
    );
  });

  it("stays signed out, and reads nothing", async () => {
    mockAddress = undefined;
    mockSignedIn = undefined;
    mockAuth = signedInAs(null);
    render(<NetworkIdentityRoute />);
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    await settle();
    expect(byWallet).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays before the switch-on, and reads nothing", async () => {
    mockActive = false;
    render(<NetworkIdentityRoute />);
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    await settle();
    expect(byWallet).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("waits while 6529.io's signed-in identity is still read, then opens it", async () => {
    mockAuth = signedInAs(null, { fetchingProfile: true });
    const { rerender } = render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
    mockAuth = signedInAs(SIGNED_IN);
    rerender(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/tester_one")
    );
  });

  it("stays when 6529.io has no handle for the wallet", async () => {
    mockAuth = signedInAs({ ...SIGNED_IN, handle: null } as never);
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when 6529.io isn't signed in", async () => {
    mockAuth = signedInAs(null);
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when 6529.io's signed-in identity doesn't list the wallet: the account just switched", async () => {
    mockAddress = SWITCHED_WALLET;
    render(<NetworkIdentityRoute />);
    await waitFor(() =>
      expect(byWallet).toHaveBeenCalledWith(SWITCHED_WALLET, expect.anything())
    );
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when the chain can't be read: the page says so itself", async () => {
    byWallet.mockRejectedValue(new Error("gateway down"));
    render(<NetworkIdentityRoute />);
    await waitFor(() => expect(byWallet).toHaveBeenCalled());
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stays when the page's Try again then reads the identity: it reads in place", async () => {
    byWallet.mockRejectedValue(new Error("gateway down"));
    render(<NetworkIdentityRoute />);
    expect(await screen.findByTestId("create-page")).toBeInTheDocument();
    byWallet.mockResolvedValue(ON_CHAIN as never);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    // The wallet's read, then the identity page's own read.
    await waitFor(() =>
      expect(byWallet.mock.calls.length).toBeGreaterThanOrEqual(3)
    );
    await settle();
    await settle();
    expect(screen.getByTestId("create-page")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  describe("with the browser's tries", () => {
    let client: QueryClient;
    beforeEach(() => {
      client = new QueryClient({
        defaultOptions: { queries: { retry: 3, retryDelay: 0 } },
      });
    });
    afterEach(() => client.clear());

    it("says the 6529 chain is slow to answer once a try failed, and Try again reads again at once", async () => {
      byWallet
        .mockRejectedValueOnce(new Error("gateway down"))
        // The next try doesn't answer: Try again doesn't wait for it.
        .mockReturnValueOnce(new Promise(() => undefined) as never);
      render(
        <QueryClientProvider client={client}>
          <NetworkIdentityRoute />
        </QueryClientProvider>
      );
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "The 6529 Network is slow to answer. Still trying…"
        )
      );
      expect(byWallet).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId("create-page")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith("/tester_one")
      );
    });

    it("opens on a read that failed before it opened, with the page's Try again, and tries no more", async () => {
      byWallet.mockRejectedValue(new Error("gateway down"));
      // A read of the wallet's identity that failed on another page.
      await client.prefetchQuery({
        ...chainIdentityByWalletQuery(IDENTITY_WALLET.toLowerCase() as Hex),
        retry: false,
      });
      render(
        <QueryClientProvider client={client}>
          <NetworkIdentityRoute />
        </QueryClientProvider>
      );
      expect(await screen.findByTestId("create-page")).toBeInTheDocument();
      await settle();
      expect(byWallet).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("opens on the identity page's own read that failed before it opened, and tries it no more", async () => {
      // 6529.io groups the wallet under old_name, so the identity page's own
      // read is by old_name's primary wallet, which the gateway fails.
      mockAuth = signedInAs(STALE);
      byWallet.mockImplementation(async (wallet) => {
        if (wallet.toLowerCase() === STALE_PRIMARY) {
          throw new Error("gateway down");
        }
        return ON_CHAIN as never;
      });
      // Both reads were made on the identity page: the wallet's answered,
      // and the page's own failed.
      await client.prefetchQuery(
        chainIdentityByWalletQuery(IDENTITY_WALLET.toLowerCase() as Hex)
      );
      await client.prefetchQuery({
        ...chainIdentityOfQuery(walletsOf(STALE)),
        retry: false,
      });
      render(
        <QueryClientProvider client={client}>
          <NetworkIdentityRoute />
        </QueryClientProvider>
      );
      // The page shows at once: no "Reading" through a round of tries.
      expect(screen.queryAllByTestId("create-page")).toHaveLength(1);
      await settle();
      const pageReads = byWallet.mock.calls.filter(
        ([wallet]) => wallet === STALE_PRIMARY
      );
      expect(pageReads).toHaveLength(1);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("reads first, before any try failed", async () => {
      byWallet.mockReturnValue(new Promise(() => undefined) as never);
      render(
        <QueryClientProvider client={client}>
          <NetworkIdentityRoute />
        </QueryClientProvider>
      );
      await waitFor(() => expect(byWallet).toHaveBeenCalled());
      await settle();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Reading the 6529 Network…"
      );
      expect(
        screen.queryByRole("button", { name: "Try again" })
      ).not.toBeInTheDocument();
    });
  });
});

describe("useIdentityPageDecision", () => {
  function Decision() {
    const decision = useIdentityPageDecision();
    return (
      <output data-testid="decision">
        {decision === undefined ? "deciding" : String(decision)}
      </output>
    );
  }
  const decision = () => screen.getByTestId("decision");

  it("is still deciding while the wallet reconnects, then gives the page to open", async () => {
    mockStatus = "reconnecting";
    const { rerender } = render(<Decision />);
    await settle();
    expect(decision()).toHaveTextContent("deciding");
    mockStatus = null;
    rerender(<Decision />);
    await waitFor(() => expect(decision()).toHaveTextContent("tester_one"));
  });

  it("is still deciding while the chain's answer for the wallet is read", async () => {
    byWallet.mockReturnValue(new Promise(() => undefined) as never);
    render(<Decision />);
    await settle();
    expect(byWallet).toHaveBeenCalled();
    expect(decision()).toHaveTextContent("deciding");
  });

  it.each([
    [
      "no identity on the chain",
      () => byWallet.mockResolvedValue(null as never),
    ],
    [
      "the chain can't be read",
      () => byWallet.mockRejectedValue(new Error("gateway down")),
    ],
    [
      "signed out",
      () => {
        mockAddress = undefined;
        mockSignedIn = undefined;
        mockAuth = signedInAs(null);
      },
    ],
    ["before the switch-on", () => (mockActive = false)],
  ])("decides the page stays: %s", async (_state, arrange) => {
    arrange();
    render(<Decision />);
    await waitFor(() => expect(decision()).toHaveTextContent("null"));
  });

  it("leaves a read that failed for the page that stays: it opens on the failure, not on a new round of tries", async () => {
    byWallet.mockRejectedValue(new Error("gateway down"));
    // The page that stays reads the same answer when it opens, and opens on
    // a failed one, as ChainIdentityPage does: its own test pins that.
    function PageRead() {
      useQuery({
        ...chainIdentityByWalletQuery(IDENTITY_WALLET.toLowerCase() as Hex),
        retryOnMount: false,
      });
      return null;
    }
    function DecisionAndPage({ page }: { readonly page: boolean }) {
      return (
        <>
          <Decision />
          {page ? <PageRead /> : null}
        </>
      );
    }
    const { rerender } = render(<DecisionAndPage page={false} />);
    await waitFor(() => expect(decision()).toHaveTextContent("null"));
    rerender(<DecisionAndPage page />);
    await settle();
    expect(byWallet).toHaveBeenCalledTimes(1);
    expect(decision()).toHaveTextContent("null");
  });

  it("reads again on opening after a read that failed elsewhere: the chain may answer now", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    byWallet.mockRejectedValueOnce(new Error("gateway down"));
    await client.prefetchQuery(
      chainIdentityByWalletQuery(IDENTITY_WALLET.toLowerCase() as Hex)
    );
    render(
      <QueryClientProvider client={client}>
        <Decision />
      </QueryClientProvider>
    );
    await waitFor(() => expect(decision()).toHaveTextContent("tester_one"));
    client.clear();
  });

  it("still decides the page stays while a read that failed is read again", async () => {
    byWallet.mockRejectedValue(new Error("gateway down"));
    function ReadAgain() {
      const queryClient = useQueryClient();
      return (
        <button
          type="button"
          onClick={() => void readChainIdentityAgain(queryClient)}
        >
          Read again
        </button>
      );
    }
    render(
      <>
        <Decision />
        <ReadAgain />
      </>
    );
    await waitFor(() => expect(decision()).toHaveTextContent("null"));
    byWallet.mockReturnValue(new Promise(() => undefined) as never);
    fireEvent.click(screen.getByRole("button", { name: "Read again" }));
    await settle();
    expect(byWallet).toHaveBeenCalledTimes(2);
    expect(decision()).toHaveTextContent("null");
  });

  it("decides the page stays for a wallet in another identity than the one 6529.io groups it under", async () => {
    mockAuth = signedInAs(STALE);
    byWallet.mockImplementation(
      async (wallet) =>
        (wallet.toLowerCase() === STALE_PRIMARY ? ELSEWHERE : ON_CHAIN) as never
    );
    render(<Decision />);
    await waitFor(() => expect(decision()).toHaveTextContent("null"));
  });

  it("is still deciding while the identity page's own read of the chain comes in", async () => {
    mockAuth = signedInAs(STALE);
    byWallet.mockImplementation((wallet) =>
      wallet.toLowerCase() === STALE_PRIMARY
        ? (new Promise(() => undefined) as never)
        : (Promise.resolve(ON_CHAIN) as never)
    );
    render(<Decision />);
    await waitFor(() =>
      expect(byWallet).toHaveBeenCalledWith(STALE_PRIMARY, expect.anything())
    );
    await settle();
    expect(decision()).toHaveTextContent("deciding");
  });
});
