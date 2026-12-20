import { t } from "@/i18n/messages";
import {
  memeLabCard,
  memeLabMarketData,
  memeLabStats,
} from "@/__tests__/fixtures/memeLabFixtures";
import { ApiMemeLabTokenTypeEnum } from "@/generated/models/ApiMemeLab";
import type { ApiMemeLabStats } from "@/generated/models/ApiMemeLabStats";
import { SeizeConnectProvider } from "@/components/auth/SeizeConnectContext";
import { LocalizedRoute } from "@/components/i18n/LocalizedRoute";
import MemeLabPageComponent from "@/components/memelab/MemeLabPage";
import { MEME_FOCUS } from "@/components/the-memes/MemeShared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { createConfig, http, WagmiProvider } from "wagmi";
import { mainnet } from "wagmi/chains";

// Mock TitleContext
jest.mock("@/contexts/TitleContext", () => ({
  useTitle: jest.fn(() => ({
    title: "Test Title",
    setTitle: jest.fn(),
  })),
}));

// Mock core components
jest.mock("@/components/nothingHereYet/NothingHereYetSummer", () => ({
  __esModule: true,
  default: () => <div data-testid="nothing-here-yet" />,
}));

jest.mock("@/components/nft-marketplace-links/NFTMarketplaceLinks", () => ({
  __esModule: true,
  default: () => <div data-testid="marketplace-links" />,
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
      data-testid="collect-detail-actions"
      data-collection={collection}
      data-token-id={tokenId}
      onClick={onMarketChange}
    >
      Complete marketplace action
    </button>
  ),
}));

jest.mock("@/components/download/Download", () => ({
  __esModule: true,
  default: ({ href }: { href: string }) => (
    <div data-testid="download" data-href={href} />
  ),
}));
// Mock Next.js components
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img alt={props.alt || ""} {...props} />,
}));

// Mock navigation
jest.mock("next/navigation", () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
  usePathname: jest.fn(),
}));

// Mock contexts
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: jest.fn(),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

// Mock hooks
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: ({
    handleOrWallet,
  }: {
    readonly handleOrWallet?: string | null | undefined;
  }) => ({
    profile: handleOrWallet ? { handle: handleOrWallet, pfp: null } : null,
    isLoading: false,
  }),
}));

// Mock API services
jest.mock("@/services/6529api", () => ({
  fetchUrl: jest.fn(),
  fetchAllPages: jest.fn(),
}));

// Mock components that use React Query
jest.mock("@/components/nft-image/NFTImage", () => ({
  __esModule: true,
  default: () => <div data-testid="nft-image" />,
}));

jest.mock("@/components/nft-transfer/TransferSingle", () => ({
  __esModule: true,
  default: () => <div data-testid="transfer-single" />,
  TransferSingleActions: () => <div data-testid="transfer-single-actions" />,
}));

jest.mock("@/components/nft-navigation/NftNavigation", () => ({
  __esModule: true,
  default: () => <div data-testid="nft-navigation" />,
}));

jest.mock("@/components/leaderboard/MemeLabLeaderboard", () => ({
  __esModule: true,
  default: () => <div data-testid="meme-lab-leaderboard" />,
}));

jest.mock("@/components/timeline/Timeline", () => ({
  __esModule: true,
  default: () => <div data-testid="timeline" />,
}));

jest.mock("@/components/nft-attributes/NFTAttributes", () => ({
  __esModule: true,
  default: () => <div data-testid="nft-attributes" />,
}));

const mockPrintMemeReferences = jest.fn(() => (
  <div data-testid="meme-references" />
));

jest.mock("@/components/rememes/RememePage", () => ({
  printMemeReferences: (...args: unknown[]) => mockPrintMemeReferences(...args),
}));

jest.mock("@/components/the-memes/ArtistProfileHandle", () => ({
  __esModule: true,
  default: () => <span data-testid="artist-profile-handle" />,
}));

jest.mock("@/components/latest-activity/LatestActivityRow", () => ({
  __esModule: true,
  default: () => <tr data-testid="activity-row" />,
}));

const mockNftMarketActivity = jest.fn(
  ({
    contract,
    tokenId,
    locale,
  }: {
    contract: string;
    tokenId: string;
    locale?: string;
  }) => (
    <div
      data-testid="nft-market-activity"
      data-contract={contract}
      data-token-id={tokenId}
      data-locale={locale}
    />
  )
);

jest.mock("@/components/nft-market-activity/NftMarketActivity", () => ({
  __esModule: true,
  default: (props: { contract: string; tokenId: string; locale?: string }) =>
    mockNftMarketActivity(props),
}));
jest.mock("@/components/nft-market-depth/MarketDepthPanel", () => ({
  __esModule: true,
  default: ({
    active,
    refreshKey,
  }: {
    readonly active: boolean;
    readonly refreshKey?: number;
  }) => (
    <div
      data-testid="market-depth"
      data-refresh-key={refreshKey}
      hidden={!active}
    />
  ),
}));

jest.mock("@/components/pagination/Pagination", () => ({
  __esModule: true,
  default: () => <div data-testid="pagination" />,
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(() => ({
    isAuthenticated: false,
    seizeConnect: jest.fn(),
    seizeAcceptConnection: jest.fn(),
    address: undefined,
    hasInitializationError: false,
    initializationError: null,
  })),
  SeizeConnectProvider: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}));

// Import mocks
const mockUseRouter = jest.fn();
const mockUseSearchParams = jest.fn();
const mockUsePathname = jest.fn();
const mockFetchUrl = jest.fn();
const mockFetchAllPages = jest.fn();
const mockUseAuth = jest.fn();
const mockUseCookieConsent = jest.fn();
const mockUseCapacitor = jest.fn();

// Setup mock implementations
require("next/navigation").useRouter = mockUseRouter;
require("next/navigation").useSearchParams = mockUseSearchParams;
require("next/navigation").usePathname = mockUsePathname;
require("@/services/6529api").fetchUrl = mockFetchUrl;
require("@/services/6529api").fetchAllPages = mockFetchAllPages;
require("@/components/auth/Auth").useAuth = mockUseAuth;
require("@/components/cookies/CookieConsentContext").useCookieConsent =
  mockUseCookieConsent;
require("@/hooks/useCapacitor").default = mockUseCapacitor;

const expectAbortSignalOptions = expect.objectContaining({
  signal: expect.objectContaining({ aborted: false }),
});

const MEME_LAB_TEST_MINT_DATE_FORMAT = {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
} satisfies Intl.DateTimeFormatOptions;

function mockSearchParamsWithFocus(
  focus: MEME_FOCUS | null = null,
  locale?: string,
  returnTo?: string
) {
  const values = new Map<string, string>();
  if (focus) {
    values.set("focus", focus);
  }
  if (locale) {
    values.set("locale", locale);
  }
  if (returnTo) {
    values.set("returnTo", returnTo);
  }
  const queryString = new URLSearchParams(Array.from(values)).toString();

  mockUseSearchParams.mockReturnValue({
    get: jest.fn((key: string) => values.get(key) ?? null),
    toString: jest.fn().mockReturnValue(queryString),
  });
}

beforeEach(() => {
  jest.clearAllMocks();

  // Setup default mock returns
  mockSearchParamsWithFocus();
  mockUsePathname.mockReturnValue("/meme-lab/1");

  mockUseRouter.mockReturnValue({
    replace: jest.fn(),
  });

  mockUseAuth.mockReturnValue({
    connectedProfile: {
      wallets: [{ wallet: "0xabc" }],
    },
  });

  mockUseCookieConsent.mockReturnValue({
    country: "US",
  });

  mockUseCapacitor.mockReturnValue({
    isIos: false,
  });

  mockFetchAllPages.mockResolvedValue([]);
  mockFetchUrl.mockResolvedValue({ data: [], count: 0 });
});

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

// Test wrapper with QueryClient
const renderWithQueryClient = (component: React.ReactElement) => {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>{component}</QueryClientProvider>
  );
};

// Test data factories
function createMockNft(
  overrides: NonNullable<Parameters<typeof memeLabCard>[0]> = {},
  stats: ApiMemeLabStats | null = memeLabStats()
) {
  return {
    data: [
      memeLabCard({
        collection: "Test Collection",
        token_type: ApiMemeLabTokenTypeEnum.Erc721,
        uri: "https://metadata.example/lab.json",
        metadata: {
          attributes: [],
          image_details: { format: "PNG" },
          animation_details: { format: "MP4" },
        },
        market_data: memeLabMarketData(),
        ...overrides,
        media: {
          image: "https://test.com/image.png",
          animation: "",
          ...overrides.media,
        },
        stats,
      }),
    ],
  };
}

function createMockTransactions(balance: number) {
  return {
    data: [
      {
        created_at: new Date("2023-01-01"),
        transaction: "0x123",
        block: 12345,
        transaction_date: new Date("2023-01-01"),
        from_address: "0x0000000000000000000000000000000000000000",
        from_display: null,
        to_address: "0xabc",
        to_display: null,
        contract: "0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb",
        token_id: 1,
        token_count: balance,
        value: 0,
        royalties: 0,
        gas_gwei: 0,
        gas_price: 0,
        gas_price_gwei: 0,
        gas: 0,
      },
    ],
  };
}

function setupMockApiCalls(
  balance = 1,
  nftOverrides: NonNullable<Parameters<typeof memeLabCard>[0]> = {},
  statsOverrides: Partial<ApiMemeLabStats> = {}
) {
  const nft = createMockNft(nftOverrides, memeLabStats(statsOverrides));
  const transactions = createMockTransactions(balance);
  const activity = { data: [], count: 0 };

  mockFetchUrl.mockImplementation((url: string) => {
    if (url.includes("/api/meme-labs")) return Promise.resolve(nft);
    if (url.includes("transactions_memelab") && url.includes("wallet="))
      return Promise.resolve(transactions);
    if (url.includes("transactions_memelab") && url.includes("page_size"))
      return Promise.resolve(activity);
    if (url.includes("nft_history")) return Promise.resolve({ data: [] });
    return Promise.resolve({ data: [] });
  });
}

describe("MemeLabPageComponent", () => {
  it("preserves five decimal places in translated ETH prices", async () => {
    setupMockApiCalls(1, {
      mint_price: 1234.01234,
    });
    renderWithQueryClient(<MemeLabPageComponent nftId="1" locale="de-DE" />);
    expect(await screen.findByText("1.234,01234")).toBeVisible();
  });

  it("keeps explicit English in Meme Lab navigation", async () => {
    setupMockApiCalls(1, {
      market_data: memeLabMarketData({ has_distribution: true }),
    });
    renderWithQueryClient(
      <LocalizedRoute requestedLocale="en-US">
        <MemeLabPageComponent nftId="1" />
      </LocalizedRoute>
    );

    expect(
      await screen.findByRole("link", { name: "Test Collection" })
    ).toHaveAttribute(
      "href",
      "/meme-lab/collection/Test-Collection?locale=en-US"
    );
    expect(
      screen.getByRole("link", { name: "Back to Meme Lab" })
    ).toHaveAttribute("href", "/meme-lab?locale=en-US");
    expect(
      screen.getByRole("link", { name: "Distribution Plan" })
    ).toHaveAttribute("href", "/meme-lab/1/distribution?locale=en-US");
  });

  it("renders without crashing", async () => {
    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    const actions = screen.getByTestId("collect-detail-actions");
    expect(actions).toHaveAttribute("data-collection", "memelab");
    expect(actions).toHaveAttribute("data-token-id", "1");
    expect(screen.getByTestId("market-depth")).toHaveAttribute(
      "data-refresh-key",
      "0"
    );
    fireEvent.click(actions);
    expect(screen.getByTestId("market-depth")).toHaveAttribute(
      "data-refresh-key",
      "1"
    );

    expect(
      screen.getByRole("heading", { name: "Meme Lab Card 1 - Test NFT" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Meme Lab" })
    ).toHaveAttribute("href", "/meme-lab");
    expect(
      screen.getByRole("navigation", { name: "Meme Lab page sections" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(
      screen.queryByRole("button", { name: "The Art" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "The Memes References" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Created by")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Test Artist" })).toHaveAttribute(
      "href",
      "/testartist"
    );
    expect(screen.getAllByText("Collection").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "Test Collection" })
    ).toHaveAttribute("href", "/meme-lab/collection/Test-Collection");
    expect(screen.queryByRole("heading", { name: "NFT" })).toBeNull();
    expect(screen.queryByText("Artist Name")).not.toBeInTheDocument();
    expect(screen.queryByText("Artist Profile")).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Card details" })).queryByText(
        "Collectors"
      )
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Edition Stats" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Meme Collectors" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Market Overview")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("nft-image")).toHaveLength(1);
  });

  it("returns to the originating profile collected card", async () => {
    const returnTo =
      "/Shelby/collected?collection=memelab&page=2#collected-card-memelab-1";
    mockSearchParamsWithFocus(null, undefined, returnTo);
    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    expect(
      screen.getByRole("link", { name: "Back to Shelby's collected" })
    ).toHaveAttribute("href", returnTo);
    expect(
      screen.getByRole("link", { name: "Back to Meme Lab" }).parentElement
    ).toHaveClass("tw-hidden", "md:tw-flex");
  });

  it("fetches the card, market data, metadata and stats in one request", async () => {
    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    expect(mockFetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/meme-labs?id=1&include_stats=true&include_metadata=true&include_market_data=true",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(
      mockFetchUrl.mock.calls.filter(([url]) => url.includes("/api/meme-labs"))
    ).toHaveLength(1);
  });

  it("shows user balance when wallet is connected", async () => {
    setupMockApiCalls(2);

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(mockFetchUrl).toHaveBeenCalledWith(
        expect.stringContaining("transactions_memelab?wallet=0xabc&id=1"),
        expectAbortSignalOptions
      );
    });
  });

  it("routes legacy your cards focus to overview while preserving ownership content", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.YOUR_CARDS);

    setupMockApiCalls(1);

    const mockWagmiConfig = createConfig({
      chains: [mainnet],
      transports: {
        [mainnet.id]: http(),
      },
    });

    await act(async () => {
      renderWithQueryClient(
        <WagmiProvider config={mockWagmiConfig}>
          <SeizeConnectProvider>
            <MemeLabPageComponent nftId="1" />
          </SeizeConnectProvider>
        </WagmiProvider>
      );
    });

    await waitFor(
      () => {
        expect(mockFetchUrl).toHaveBeenCalledWith(
          expect.stringContaining("transactions_memelab?wallet=0xabc"),
          expectAbortSignalOptions
        );
        expect(
          screen.getByRole("button", { name: "Overview" })
        ).toHaveAttribute("aria-current", "page");
        expect(
          screen.queryByRole("button", { name: "Your Cards" })
        ).not.toBeInTheDocument();
        expect(screen.getByText("x1")).toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  });

  it("fetches activity data for activity tab", async () => {
    setupMockApiCalls();
    mockSearchParamsWithFocus(MEME_FOCUS.ACTIVITY);

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" locale="de-DE" />);
    });

    expect(await screen.findByTestId("nft-market-activity")).toHaveAttribute(
      "data-token-id",
      "1"
    );
    expect(screen.getByTestId("nft-market-activity")).toHaveAttribute(
      "data-locale",
      "de-DE"
    );
  });

  it("fetches NFT history data", async () => {
    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(mockFetchAllPages).toHaveBeenCalledWith(
        expect.stringContaining(
          "nft_history/0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb/1"
        ),
        expectAbortSignalOptions
      );
    });
  });

  it("handles different focus tabs from URL params", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.ACTIVITY);

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("region", { name: "Meme Lab activity" })
      ).toBeInTheDocument();
      expect(screen.getAllByTestId("market-depth")).toHaveLength(1);
    });
  });

  it("keeps artwork details in Overview and opens the market in its own tab", async () => {
    setupMockApiCalls();
    const queryClient = createTestQueryClient();
    const page = () => (
      <QueryClientProvider client={queryClient}>
        <MemeLabPageComponent nftId="1" />
      </QueryClientProvider>
    );
    const { rerender } = render(page());
    const details = await screen.findByRole("button", {
      name: "Listings & offers",
    });
    expect(details).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("heading", { name: "Properties" })).toBeVisible();
    fireEvent.click(details);
    expect(mockUseRouter().replace).toHaveBeenLastCalledWith(
      "/meme-lab/1?focus=listings-and-offers",
      { scroll: false }
    );
    mockSearchParamsWithFocus(MEME_FOCUS.MARKET);
    rerender(page());
    expect(screen.getByTestId("market-depth")).toBeVisible();
    expect(
      screen.queryByRole("heading", { name: "Properties" })
    ).not.toBeInTheDocument();
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);
    rerender(page());
    expect(
      await screen.findByRole("heading", { name: "Properties" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getAllByTestId("market-depth")).toHaveLength(1);
    mockSearchParamsWithFocus(MEME_FOCUS.LIVE);
    rerender(page());
    expect(screen.getByRole("heading", { name: "Properties" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "About this artwork" })
    ).not.toBeInTheDocument();
  });

  it("renders activity tab content", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.ACTIVITY);

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("region", { name: "Meme Lab activity" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Card Volumes" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Card Activity" })
      ).toBeInTheDocument();
    });
  });

  it("renders collectors tab leaderboard", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.COLLECTORS);

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      const collectorsRegion = screen.getByRole("region", {
        name: "Meme Lab collectors leaderboard",
      });

      expect(collectorsRegion).toBeInTheDocument();
      expect(
        within(collectorsRegion).getByText("Collectors")
      ).toBeInTheDocument();
      expect(within(collectorsRegion).getByText("10")).toBeInTheDocument();
      expect(
        within(collectorsRegion).getByText("6529 Museum")
      ).toBeInTheDocument();
      expect(
        within(collectorsRegion).getByText("% Unique")
      ).toBeInTheDocument();
      expect(
        within(collectorsRegion).getByText("% Unique ex. 6529 Museum")
      ).toBeInTheDocument();
      expect(within(collectorsRegion).getAllByText("10%")).toHaveLength(2);
      expect(within(collectorsRegion).queryByText("Edition Size")).toBeNull();
      expect(
        within(collectorsRegion).queryByText("Edition Size ex. 6529 Museum")
      ).toBeNull();
      expect(
        within(collectorsRegion).getByTestId("meme-lab-leaderboard")
      ).toBeInTheDocument();
    });
  });

  it("renders burnt collector stats when editions are burnt", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.COLLECTORS);

    setupMockApiCalls(
      1,
      {},
      {
        burnt: 1,
        edition_size_not_burnt: 99,
        edition_size_not_burnt_rank: 2,
        percent_unique_not_burnt: 0.09,
        percent_unique_not_burnt_rank: 3,
      }
    );

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      const collectorsRegion = screen.getByRole("region", {
        name: "Meme Lab collectors leaderboard",
      });

      expect(
        within(collectorsRegion).getByText("% Unique ex. Burnt")
      ).toBeInTheDocument();
      expect(
        within(collectorsRegion).getByText("% Unique ex. Burnt and 6529 Museum")
      ).toBeInTheDocument();
      expect(within(collectorsRegion).queryByText("Burnt")).toBeNull();
      expect(
        within(collectorsRegion).queryByText("Edition Size ex. Burnt")
      ).toBeNull();
      expect(
        within(collectorsRegion).queryByText(
          "Edition Size ex. Burnt and 6529 Museum"
        )
      ).toBeNull();
    });
  });

  it("renders timeline tab content", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.TIMELINE);

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("region", { name: "Meme Lab timeline" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("timeline")).toBeInTheDocument();
    });
  });

  it("falls back to top-level media URLs for art links", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);

    setupMockApiCalls(1, {
      media: {
        image: "https://top-level.example/image.png",
        animation: "https://top-level.example/animation.mp4",
      },
      metadata: {
        attributes: [],
        image_details: { format: "PNG" },
        animation_details: { format: "MP4" },
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("link", {
          name: "https://metadata.example/lab.json",
        })
      ).toHaveAttribute("href", "https://metadata.example/lab.json");
      expect(
        screen.getByRole("link", { name: "Open JSON in new tab" })
      ).toHaveAttribute("href", "https://metadata.example/lab.json");
      expect(
        screen.getByRole("link", {
          name: "https://top-level.example/image.png",
        })
      ).toHaveAttribute("href", "https://top-level.example/image.png");
      expect(
        screen.getByRole("link", { name: "Open image in new tab" })
      ).toHaveAttribute("href", "https://top-level.example/image.png");
      expect(
        screen.getByRole("link", {
          name: "https://top-level.example/animation.mp4",
        })
      ).toHaveAttribute("href", "https://top-level.example/animation.mp4");
      expect(
        screen.getByRole("link", { name: "Open animation in new tab" })
      ).toHaveAttribute("href", "https://top-level.example/animation.mp4");
    });
  });

  it("localizes asset controls without changing their metadata targets", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART, "de-DE");
    const image = "https://top-level.example/image.png";
    setupMockApiCalls(1, {
      media: { image, animation: "https://top-level.example/animation.mp4" },
      metadata: {
        attributes: [],
        image_details: { format: "PNG" },
        animation_details: { format: "MP4" },
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" locale="de-DE" />);
    });

    const link = await screen.findByRole("link", {
      name: t("de-DE", "theMemes.detail.art.links.openImage"),
    });
    expect(link).not.toHaveAccessibleName("Open image in new tab");
    expect(link).toHaveTextContent(
      t("de-DE", "theMemes.detail.art.links.open")
    );
    expect(link).toHaveAttribute("href", image);
    expect(
      screen.getByRole("link", {
        name: t("de-DE", "collectionControls.assets.openJson"),
      })
    ).toHaveAttribute("href", "https://metadata.example/lab.json");
  });

  it("prefers metadata animation_url over top-level animation for art links", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);

    setupMockApiCalls(1, {
      media: { animation: "https://cdn.example.com/animation.mp4" },
      metadata: {
        attributes: [],
        image_details: { format: "PNG" },
        animation_details: { format: "HTML" },
        animation_url: "https://arweave.net/animation.html",
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("link", {
          name: "https://arweave.net/animation.html",
        })
      ).toHaveAttribute("href", "https://arweave.net/animation.html");
      expect(
        screen.getByRole("link", { name: "Open animation in new tab" })
      ).toHaveAttribute("href", "https://arweave.net/animation.html");
    });
  });

  it("ignores whitespace metadata.image and falls back to the top-level image", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);

    setupMockApiCalls(1, {
      media: { image: "  https://top-level.example/image.png  " },
      metadata: {
        attributes: [],
        image: "   ",
        image_details: { format: "PNG" },
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(
        screen.getByRole("link", {
          name: "https://top-level.example/image.png",
        })
      ).toHaveAttribute("href", "https://top-level.example/image.png");
      expect(
        screen.getByRole("link", { name: "Open image in new tab" })
      ).toHaveAttribute("href", "https://top-level.example/image.png");
      expect(screen.getAllByTestId("download")[0]).toHaveAttribute(
        "data-href",
        "https://top-level.example/image.png"
      );
    });
  });

  it("does not crash on live tab when API media fields are null", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.LIVE);

    setupMockApiCalls(1, {
      uri: null,
      media: { image: null, animation: null },
      metadata: {
        attributes: [],
        image: null,
        animation: null,
        animation_url: null,
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(screen.getByText("Created by")).toBeInTheDocument();
      expect(screen.getAllByText("Collection").length).toBeGreaterThan(0);
      expect(screen.queryByRole("heading", { name: "NFT" })).toBeNull();
    });
  });

  it("treats metadata.animation_url-only NFTs as animated", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);

    setupMockApiCalls(1, {
      media: { animation: "" },
      metadata: {
        attributes: [],
        image_details: { format: "PNG", width: 1200, height: 800 },
        animation_details: { format: "HTML", width: 1920, height: 1080 },
        animation_url: "https://metadata.example/animation.html",
        image: "https://metadata.example/image.png",
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("nft-image")).toHaveLength(2);
      expect(screen.getByRole("button", { name: "Overview" })).toHaveAttribute(
        "aria-current",
        "page"
      );
      expect(
        screen.getByRole("link", {
          name: "https://metadata.example/animation.html",
        })
      ).toHaveAttribute("href", "https://metadata.example/animation.html");
      expect(
        screen.getByRole("link", { name: "Open image in new tab" })
      ).toHaveAttribute("href", "https://metadata.example/image.png");
      expect(
        screen.getByRole("link", { name: "Open animation in new tab" })
      ).toHaveAttribute("href", "https://metadata.example/animation.html");
      expect(screen.getByText("File type")).toBeInTheDocument();
      expect(screen.getByText("Animation - HTML")).toBeInTheDocument();
      expect(screen.getByText("Dimensions")).toBeInTheDocument();
      expect(screen.getByText("1,920 x 1,080")).toBeInTheDocument();
    });
  });

  it("shows image metadata in additional details when the NFT has no animation", async () => {
    mockSearchParamsWithFocus(MEME_FOCUS.THE_ART);

    setupMockApiCalls(1, {
      media: { image: "https://metadata.example/image.png" },
      metadata: {
        attributes: [],
        image_details: { format: "PNG", width: 1200, height: 800 },
        image: "https://metadata.example/image.png",
      },
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(screen.getAllByTestId("nft-image")).toHaveLength(1);
      expect(screen.getByText("Image - PNG")).toBeInTheDocument();
      expect(screen.getByText("1,200 x 800")).toBeInTheDocument();
    });
  });

  it("handles an empty card response", async () => {
    mockFetchUrl.mockResolvedValue({ data: [] });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    expect(
      screen.getByRole("heading", { name: "Meme Lab" })
    ).toBeInTheDocument();
  });

  it("calculates user balance correctly", async () => {
    const transactions = {
      data: [
        {
          from_address: "0x0000000000000000000000000000000000000000",
          to_address: "0xabc",
          token_count: 3,
          value: 0,
          transaction_date: new Date("2023-01-01"),
          transaction: "0x123",
          block: 12345,
          created_at: new Date("2023-01-01"),
          from_display: null,
          to_display: null,
          contract: "0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb",
          token_id: 1,
          royalties: 0,
          gas_gwei: 0,
          gas_price: 0,
          gas_price_gwei: 0,
          gas: 0,
        },
        {
          from_address: "0xabc",
          to_address: "0xdef",
          token_count: 1,
          value: 0,
          transaction_date: new Date("2023-01-02"),
          transaction: "0x456",
          block: 12346,
          created_at: new Date("2023-01-02"),
          from_display: null,
          to_display: null,
          contract: "0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb",
          token_id: 1,
          royalties: 0,
          gas_gwei: 0,
          gas_price: 0,
          gas_price_gwei: 0,
          gas: 0,
        },
      ],
    };

    mockFetchUrl.mockImplementation((url: string) => {
      if (url.includes("/api/meme-labs"))
        return Promise.resolve(createMockNft());
      if (url.includes("transactions_memelab") && url.includes("wallet="))
        return Promise.resolve(transactions);
      if (url.includes("transactions_memelab") && url.includes("page_size"))
        return Promise.resolve({ data: [], count: 0 });
      return Promise.resolve({ data: [] });
    });

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(mockFetchUrl).toHaveBeenCalledWith(
        expect.stringContaining("transactions_memelab?wallet=0xabc&id=1"),
        expectAbortSignalOptions
      );
    });
  });

  it("handles disconnected wallet state", async () => {
    mockUseAuth.mockReturnValue({
      connectedProfile: null,
    });

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    // Should not fetch user transactions when wallet not connected
    expect(mockFetchUrl).not.toHaveBeenCalledWith(
      expect.stringContaining("transactions_memelab?wallet=")
    );
  });

  it("sets page title correctly", async () => {
    const mockSetTitle = jest.fn();
    require("@/contexts/TitleContext").useTitle.mockReturnValue({
      title: "Test Title",
      setTitle: mockSetTitle,
    });

    setupMockApiCalls();

    await act(async () => {
      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
    });

    await waitFor(() => {
      expect(mockSetTitle).toHaveBeenCalled();
    });
  });

  describe("Data loading states", () => {
    it("renders basic structure before data loads", async () => {
      mockFetchUrl.mockResolvedValue({ data: [] });
      mockFetchAllPages.mockResolvedValue([]);

      await act(async () => {
        renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
      });

      expect(
        screen.getByRole("heading", { name: "Meme Lab" })
      ).toBeInTheDocument();
    });

    it("renders the NFT when extended stats are pending", async () => {
      mockFetchUrl.mockImplementation((url: string) =>
        Promise.resolve(
          url.includes("/api/meme-labs")
            ? {
                data: [
                  memeLabCard({
                    media: { image: "https://test.com/image.png" },
                    stats: null,
                  }),
                ],
              }
            : { data: [], count: 0 }
        )
      );

      await act(async () => {
        renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
      });

      expect(screen.getByTestId("nft-image")).toBeInTheDocument();
      expect(screen.queryByTestId("nft-navigation")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("region", { name: "Card details" })
      ).not.toBeInTheDocument();
    });

    it("uses the native reference ID array to load original Memes", async () => {
      mockSearchParamsWithFocus(MEME_FOCUS.REFERENCES);
      setupMockApiCalls(1, { meme_references: [2, 3] });

      renderWithQueryClient(<MemeLabPageComponent nftId="1" />);

      await waitFor(() =>
        expect(mockFetchUrl).toHaveBeenCalledWith(
          expect.stringMatching(/\/api\/nfts\?.*&id=2,3$/),
          expect.objectContaining({ signal: expect.any(AbortSignal) })
        )
      );
    });
  });

  describe("Tab navigation", () => {
    it("updates URL when tab changes", async () => {
      const mockReplace = jest.fn();
      mockUseRouter.mockReturnValue({
        replace: mockReplace,
      });

      setupMockApiCalls();

      await act(async () => {
        renderWithQueryClient(<MemeLabPageComponent nftId="1" />);
      });

      await act(async () => {
        screen.getByRole("button", { name: "Collectors" }).click();
      });

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith(
          "/meme-lab/1?focus=collectors",
          { scroll: false }
        );
      });
    });

    it("preserves locale when tab changes", async () => {
      const mockReplace = jest.fn();
      mockUseRouter.mockReturnValue({
        replace: mockReplace,
      });
      mockSearchParamsWithFocus(null, "de-DE");

      setupMockApiCalls();

      await act(async () => {
        renderWithQueryClient(
          <MemeLabPageComponent nftId="1" locale="de-DE" />
        );
      });

      expect(
        screen.getByRole("link", {
          name: t("de-DE", "memeLab.detail.backLink.ariaLabel"),
        })
      ).toHaveAttribute("href", "/meme-lab?locale=de-DE");
      const mintDay = new Intl.DateTimeFormat(
        "de-DE",
        MEME_LAB_TEST_MINT_DATE_FORMAT
      ).format(new Date("2023-01-01"));
      expect(
        within(screen.getByTestId("meme-lab-card-live-details")).getByText(
          mintDay
        )
      ).toBeInTheDocument();
      // The header and the artwork details both show the selected locale.
      expect(screen.getAllByText(mintDay)).toHaveLength(2);
      expect(
        screen.getByRole("link", { name: "Test Collection" })
      ).toHaveAttribute(
        "href",
        "/meme-lab/collection/Test-Collection?locale=de-DE"
      );

      await act(async () => {
        screen
          .getByRole("button", {
            name: t("de-DE", "memeLab.detail.tabs.collectors"),
          })
          .click();
      });

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith(
          "/meme-lab/1?locale=de-DE&focus=collectors",
          { scroll: false }
        );
      });
    });

    it("passes locale to Meme reference links", async () => {
      mockSearchParamsWithFocus(MEME_FOCUS.REFERENCES, "de-DE");

      setupMockApiCalls();

      await act(async () => {
        renderWithQueryClient(
          <MemeLabPageComponent nftId="1" locale="de-DE" />
        );
      });

      await waitFor(() => {
        expect(
          screen.getByRole("heading", {
            name: t("de-DE", "memeLab.detail.references.title"),
          })
        ).toBeInTheDocument();
      });
      expect(mockPrintMemeReferences).toHaveBeenCalledWith(
        expect.any(Array),
        "the-memes",
        true,
        true,
        "de-DE",
        { locale: "de-DE", keepDefaultLocale: false }
      );
    });
  });
});
