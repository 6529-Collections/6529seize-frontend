import { mockGradientCollection } from "@/__tests__/fixtures/gradientFixtures";
import GradientPageComponent from "@/components/6529Gradient/GradientPage";
import { AuthContext } from "@/components/auth/Auth";
import { SeizeConnectProvider } from "@/components/auth/SeizeConnectContext";
import { CookieConsentProvider } from "@/components/cookies/CookieConsentContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { GRADIENT_CONTRACT } from "@/constants/constants";
import { TitleProvider } from "@/contexts/TitleContext";
import { fetchUrl } from "@/services/6529api";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRouter, useSearchParams } from "next/navigation";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  usePathname: () => "/6529-gradient",
  useSearchParams: jest.fn(() => new URLSearchParams()),
}));

jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn(),
}));

jest.mock("@/components/the-memes/MemePageArtViewer", () => ({
  MemePageArtViewer: () => <div data-testid="art-viewer" />,
}));
jest.mock("@/components/address/Address", () => ({
  __esModule: true,
  default: (props: any) => <div data-testid="address">{props.display}</div>,
}));
jest.mock("@/components/the-memes/ArtistProfileHandle", () => ({
  __esModule: true,
  default: () => <div data-testid="artist" />,
}));
jest.mock("@/components/you-own-nft-badge/YouOwnNftBadge", () => ({
  __esModule: true,
  default: () => <div data-testid="owner-badge" />,
}));
jest.mock("@/components/nft-navigation/NftNavigation", () => ({
  __esModule: true,
  default: ({ params }: { readonly params?: URLSearchParams }) => (
    <div data-query={params?.toString()} data-testid="nav" />
  ),
}));
jest.mock("@/components/nft-marketplace-links/NFTMarketplaceLinks", () => ({
  __esModule: true,
  default: () => <div data-testid="links" />,
}));
jest.mock("@/components/nft-market-activity/NftMarketActivity", () => ({
  __esModule: true,
  default: ({ contract, tokenId }: { contract: string; tokenId: string }) => (
    <div
      data-testid="nft-market-activity"
      data-contract={contract}
      data-token-id={tokenId}
    />
  ),
}));
jest.mock("@/components/nft-market-depth/MarketDepthPanel", () => ({
  __esModule: true,
  default: ({
    refreshKey,
    active,
    embedded,
    onReveal,
  }: {
    refreshKey?: number;
    active?: boolean;
    embedded?: boolean;
    onReveal?: () => void;
  }) => (
    <div
      data-refresh-key={refreshKey}
      data-testid="market-depth"
      hidden={!active}
      data-embedded={embedded}
    >
      <button onClick={onReveal}>Reveal market</button>
    </div>
  ),
}));
jest.mock("@/components/collect/CollectDetailActions", () => ({
  __esModule: true,
  default: ({
    collection,
    tokenId,
    onMarketChange,
  }: {
    collection: string;
    tokenId: string;
    onMarketChange?: () => void;
  }) => (
    <button
      data-family={collection}
      data-token={tokenId}
      onClick={onMarketChange}
    >
      Collect artwork
    </button>
  ),
}));
jest.mock("@/components/nft-transfer/TransferSingle", () => ({
  __esModule: true,
  default: () => <div data-testid="transfer-action" />,
  TransferSingleActions: () => <div data-testid="transfer-action" />,
}));
jest.mock("@/hooks/useCapacitor", () => () => ({ isIos: false }));

let mockConnectedAddress: string | undefined;

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({
    isAuthenticated: false,
    seizeConnect: jest.fn(),
    seizeAcceptConnection: jest.fn(),
    address: mockConnectedAddress,
    hasInitializationError: false,
    initializationError: null,
  })),
  SeizeConnectProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));

const routerReplace = jest.fn();
(useRouter as jest.Mock).mockReturnValue({
  replace: routerReplace,
});

// Import the constant for testing

type MockGradientCollection = ReturnType<typeof mockGradientCollection>;

function mockGradientFetches({
  collection = mockGradientCollection(3),
}: {
  readonly collection?: MockGradientCollection;
} = {}) {
  (fetchUrl as jest.Mock).mockImplementation((url: string) => {
    if (url.includes("/api/nfts/gradients")) {
      return Promise.resolve({ data: collection });
    }
    return Promise.resolve({ data: [] });
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
  mockConnectedAddress = undefined;
  const collection = mockGradientCollection(3);
  if (collection[0]) {
    collection[0].owner = "0x1";
    collection[0].owner_display = "TestOwner";
    collection[0].tdh__raw = 50;
  }
  mockGradientFetches({ collection });
});

function renderPage({
  wallet = "0x1",
  connectedAddress = wallet,
  searchParamsString = "",
}: {
  readonly wallet?: string;
  readonly connectedAddress?: string | undefined;
  readonly searchParamsString?: string | undefined;
} = {}) {
  mockConnectedAddress = connectedAddress;

  return render(
    <TitleProvider>
      <AuthContext.Provider
        value={{ connectedProfile: { wallets: [{ wallet }] } } as any}
      >
        <CookieConsentProvider>
          <SeizeConnectProvider>
            <GradientPageComponent
              id="1"
              searchParamsString={searchParamsString}
            />
          </SeizeConnectProvider>
        </CookieConsentProvider>
      </AuthContext.Provider>
    </TitleProvider>
  );
}

describe("GradientPage", () => {
  it("localizes the mint day, TDH, and market rate together", async () => {
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    const collection = mockGradientCollection(3);
    collection[0]!.boosted_tdh = 1234.56;
    mockGradientFetches({ collection });
    try {
      renderPage();
      expect(await screen.findByText("1.234,56")).toBeVisible();
      expect(screen.getByText("1,23")).toBeVisible();
      expect(screen.getByText("1. Jan. 2023")).toBeVisible();
    } finally {
      jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    }
  });

  it("opens the market as a dedicated tab and preserves query context", async () => {
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams("focus=listings-and-offers&locale=de-DE")
    );
    const replace = jest
      .spyOn(globalThis.history, "replaceState")
      .mockImplementation(() => undefined);
    renderPage();
    expect(await screen.findByTestId("market-depth")).toBeVisible();
    expect(screen.getByTestId("market-depth")).toHaveAttribute(
      "data-embedded",
      "true"
    );
    expect(
      screen.getByRole("button", { name: "Listings & offers" })
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.queryByRole("heading", { name: "Card Activity" })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/6529-gradient?focus=live&locale=de-DE"
    );
    fireEvent.click(screen.getByRole("button", { name: "Reveal market" }));
    expect(replace).toHaveBeenLastCalledWith(
      null,
      "",
      "/6529-gradient?focus=listings-and-offers&locale=de-DE"
    );
    replace.mockRestore();
  });
  it("shows NFT data and owner badge", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId("art-viewer")).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.getByTestId("owner-badge")).toBeInTheDocument()
    );
    expect(screen.getByTestId("transfer-action")).toBeInTheDocument();
    const collecting = screen.getByRole("button", { name: "Collect artwork" });
    const marketDepth = screen.getByTestId("market-depth");
    expect(collecting).toHaveAttribute("data-family", "gradients");
    expect(collecting).toHaveAttribute("data-token", "1");
    expect(
      screen.getAllByRole("button", { name: "Collect artwork" })
    ).toHaveLength(1);
    expect(
      collecting.compareDocumentPosition(screen.getByTestId("art-viewer"))
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    expect(collecting.compareDocumentPosition(marketDepth)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(marketDepth).toHaveAttribute("data-refresh-key", "0");
    fireEvent.click(collecting);
    expect(marketDepth).toHaveAttribute("data-refresh-key", "1");
  });

  it("returns to the originating profile collected card", async () => {
    const returnTo =
      "/Shelby/collected?collection=gradients&page=2#collected-card-gradients-1";
    const searchParams = new URLSearchParams({
      returnTo,
      untrusted: "do-not-forward",
    });

    renderPage({ searchParamsString: searchParams.toString() });

    expect(
      screen.getByRole("link", { name: "Back to Shelby's collected" })
    ).toHaveAttribute("href", returnTo);
    expect(
      screen.getByRole("link", { name: "6529 Gradient" }).parentElement
    ).toHaveClass("tw-hidden", "md:tw-flex");
    expect(await screen.findByTestId("nav")).toHaveAttribute(
      "data-query",
      new URLSearchParams({ returnTo }).toString()
    );
  });

  it("hides owner badge for non-owner", async () => {
    renderPage({ wallet: "0x2" });
    await waitFor(() =>
      expect(screen.getByTestId("art-viewer")).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.queryByTestId("owner-badge")).not.toBeInTheDocument()
    );
    expect(screen.queryByTestId("transfer-action")).not.toBeInTheDocument();
  });

  it("shows merged card activity", async () => {
    renderPage();
    const activity = await screen.findByTestId("nft-market-activity");
    expect(activity).toHaveAttribute("data-contract", GRADIENT_CONTRACT);
    expect(activity).toHaveAttribute("data-token-id", "1");
    expect(
      screen.getByRole("heading", { name: "Card Activity" })
    ).toBeInTheDocument();
  });

  it("renders navigation and rank", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("nav")).toBeInTheDocument();
    expect(screen.getByText("1/3")).toBeInTheDocument();
  });

  it("fetches correct NFT data on mount", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));

    expect(fetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/nfts/gradients?&page_size=101",
      expect.objectContaining({ signal: expect.any(Object) })
    );
  });

  it("displays NFT title correctly", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear, which indicates data has loaded
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(
      screen.getByRole("heading", { name: "Gradient #1" })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "6529 Gradient" })).toHaveAttribute(
      "href",
      "/6529-gradient"
    );
  });

  it("displays owner information", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear, indicating the component has rendered with data
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("TestOwner");
  });

  it.each([
    "web3://reader/tokenJSON/1",
    "w3://reader/tokenJSON/1",
    "data:application/json,{}",
    "onchain:application/json",
  ])(
    "shows the indexed document for %s without opening another app",
    async (uri) => {
      const collection = mockGradientCollection(1);
      if (collection[0])
        Object.assign(collection[0], {
          uri,
          metadata: { image: "onchain:image/svg+xml" },
        });
      mockGradientFetches({ collection });
      renderPage();
      const location = await screen.findByText(uri);
      expect(location.closest("a")).toBeNull();
      expect(
        screen.getByText(/onchain:image/).closest("details")
      ).toBeInTheDocument();
    }
  );

  it("displays NFT metadata", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(
      screen.getByRole("region", { name: "Card Details" })
    ).toBeInTheDocument();
    expect(screen.getByText("Mint Date")).toBeInTheDocument();
    expect(screen.getByText("Artist")).toBeInTheDocument();
    expect(screen.getByTestId("artist")).toBeInTheDocument();
    expect(screen.queryByText("Market Overview")).not.toBeInTheDocument();
    expect(screen.queryByText("Floor Price")).not.toBeInTheDocument();
    expect(screen.queryByText("Market Cap")).not.toBeInTheDocument();
    expect(screen.queryByText("Highest Offer")).not.toBeInTheDocument();
  });

  it("displays TDH information", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(screen.getByText("TDH")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument(); // boosted_tdh
    expect(screen.getByText("Unweighted TDH")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument(); // tdh__raw
    expect(screen.getByText("Gradient Rank")).toBeInTheDocument();
  });

  it("displays marketplace links", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(screen.getByTestId("links")).toBeInTheDocument();
  });

  it("shows the card activity section", async () => {
    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    // Wait for the NFT name to appear
    await waitFor(() =>
      expect(screen.getByText("Gradient #1")).toBeInTheDocument()
    );

    expect(await screen.findByText("Card Activity")).toBeInTheDocument();
    expect(
      await screen.findByTestId("nft-market-activity")
    ).toBeInTheDocument();
  });

  it("shows transfer action only for the connected owner address", async () => {
    renderPage({ wallet: "0x1", connectedAddress: "0x2" });
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId("owner-badge")).toBeInTheDocument()
    );
    expect(screen.queryByTestId("transfer-action")).not.toBeInTheDocument();
  });

  it("handles loading state correctly", () => {
    renderPage();

    // Initially, before NFT data is loaded, navigation should not show rank
    expect(screen.queryByText("1/3")).not.toBeInTheDocument();
  });

  it("keeps merged activity available independently of the NFT request", async () => {
    jest.clearAllMocks();
    const collection = mockGradientCollection(3);
    if (collection[0]) {
      collection[0].owner = "0x1";
    }
    mockGradientFetches({ collection });

    renderPage();
    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));

    expect(await screen.findByText("Card Activity")).toBeInTheDocument();
    expect(
      await screen.findByTestId("nft-market-activity")
    ).toBeInTheDocument();
  });

  it("handles wallet connection state changes", async () => {
    const { rerender } = render(
      <TitleProvider>
        <AuthContext.Provider value={{ connectedProfile: null } as any}>
          <CookieConsentProvider>
            <GradientPageComponent id="1" />
          </CookieConsentProvider>
        </AuthContext.Provider>
      </TitleProvider>
    );

    await waitFor(() => expect(fetchUrl).toHaveBeenCalledTimes(1));

    // Should show as non-owner when no connected profile
    await waitFor(() =>
      expect(screen.getByTestId("art-viewer")).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.queryByTestId("owner-badge")).not.toBeInTheDocument()
    );

    // Rerender with connected profile
    rerender(
      <TitleProvider>
        <AuthContext.Provider
          value={{ connectedProfile: { wallets: [{ wallet: "0x1" }] } } as any}
        >
          <CookieConsentProvider>
            <GradientPageComponent id="1" />
          </CookieConsentProvider>
        </AuthContext.Provider>
      </TitleProvider>
    );

    // Should now show as owner
    await waitFor(() =>
      expect(screen.getByTestId("art-viewer")).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(screen.getByTestId("owner-badge")).toBeInTheDocument()
    );
  });
});
