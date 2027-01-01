import ManifoldMinting from "@/components/manifold-minting/ManifoldMinting";
import ManifoldMintingWidget from "@/components/manifold-minting/ManifoldMintingWidget";
import NFTImage from "@/components/nft-image/NFTImage";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { getResolvedAnimationSrc } from "@/components/nft-image/utils/animation-source";
import { render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";

jest.mock(
  "@/components/manifold-minting/ManifoldMintingSubscriptionNote",
  () => ({
    __esModule: true,
    default: () => null,
  })
);

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));

jest.mock("@/components/nft-image/NFTImage", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="image" />),
}));
jest.mock("@/components/nft-attributes/NFTAttributes", () => ({
  __esModule: true,
  default: () => <div data-testid="nft-attributes" />,
}));
jest.mock("@/components/manifold-minting/ManifoldMintingWidget", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="widget" />),
}));
jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: jest.fn(() => ({
    hideNftPurchasing: false,
    shouldRedirect: false,
    reservesNftPurchasingSpace: false,
  })),
}));
jest.mock("@/components/nft-marketplace-links/NFTMarketplaceLinks", () => ({
  __esModule: true,
  default: () => <div data-testid="marketplace-links" />,
}));
jest.mock("@/components/home/now-minting/NowMintingCountdown", () => ({
  __esModule: true,
  default: () => <div data-testid="countdown" />,
}));

// Mock the Time class used in the component
jest.mock("@/helpers/time", () => ({
  Time: {
    now: jest.fn(() => ({
      toMillis: jest.fn(() => Date.now()),
      toSeconds: jest.fn(() => Date.now() / 1000),
      toDate: jest.fn(() => new Date()),
      toLocaleDateTimeString: jest.fn(() => "2023-01-01 12:00"),
      toIsoDateString: jest.fn(() => "2023-01-01"),
      toIsoTimeString: jest.fn(() => "12:00:00 UTC"),
      lt: jest.fn(() => false),
      gt: jest.fn(() => true),
    })),
    seconds: jest.fn((s) => ({
      toMillis: jest.fn(() => s * 1000),
      toSeconds: jest.fn(() => s),
      toDate: jest.fn(() => new Date(s * 1000)),
      toLocaleDateTimeString: jest.fn(() => "2023-01-01 12:00"),
      toIsoDateString: jest.fn(() => "2023-01-01"),
      toIsoTimeString: jest.fn(() => "12:00:00 UTC"),
      lt: jest.fn(() => false),
      gt: jest.fn(() => true),
    })),
  },
}));

// Mock all the helper functions to avoid implementation complexity
jest.mock("@/helpers/Helpers", () => ({
  areEqualAddresses: jest.fn(() => true),
  capitalizeEveryWord: jest.fn((s: string) => s),
  fromGWEI: jest.fn((n: number) => n / 1e18),
  getNameForContract: jest.fn(() => "Memes by 6529"),
  getPathForContract: jest.fn(() => "memes"),
  parseNftDescriptionToHtml: jest.fn((d: string) => d),
}));

jest.mock("@/hooks/useManifoldClaim", () => {
  // Create mock Time objects that include all necessary methods
  const createMockTime = (ms = Date.now()): any => ({
    lt: jest.fn(() => false),
    gt: jest.fn(() => true),
    gte: jest.fn(() => true),
    lte: jest.fn(() => false),
    eq: jest.fn(() => false),
    minus: jest.fn(() => createMockTime()),
    plus: jest.fn(() => createMockTime()),
    toMillis: jest.fn(() => ms),
    toDate: jest.fn(() => new Date(ms)),
    toSeconds: jest.fn(() => ms / 1000),
    toLocaleDateTimeString: jest.fn(() => "2023-01-01 12:00"),
    toIsoDateString: jest.fn(() => "2023-01-01"),
    toIsoTimeString: jest.fn(() => "12:00:00 UTC"),
  });

  return {
    __esModule: true,
    getMemePhaseIdForRootPhase: jest.requireActual("@/hooks/useManifoldClaim")
      .getMemePhaseIdForRootPhase,
    useManifoldClaim: jest.fn(),
    ManifoldClaimStatus: {
      ACTIVE: "active",
      UPCOMING: "upcoming",
      ENDED: "ended",
    },
    ManifoldPhase: {
      ALLOWLIST: "Allowlist",
      PUBLIC: "Public Phase",
    },
    buildMemesPhases: jest.fn(() => [
      {
        id: "0",
        name: "Phase 0 (Allowlist)",
        type: "Allowlist",
        start: createMockTime(Date.now() - 3600000), // 1 hour ago
        end: createMockTime(Date.now() + 3600000), // 1 hour from now
      },
      {
        id: "public",
        name: "Public Phase",
        type: "Public Phase",
        start: createMockTime(Date.now() + 3600000), // 1 hour from now
        end: createMockTime(Date.now() + 86400000), // 1 day from now
      },
    ]),
  };
});

// Mock the constants
jest.mock("@/constants/constants", () => ({
  ETHEREUM_ICON_TEXT: "Ξ",
  MANIFOLD_LAZY_CLAIM_CONTRACT: "0x2",
  MEMES_CONTRACT: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
}));

const { useManifoldClaim } = require("@/hooks/useManifoldClaim") as {
  useManifoldClaim: jest.Mock;
};

const mockFetch = jest.fn();
globalThis.fetch = mockFetch;

const createMockManifoldInstance = (overrides = {}) => ({
  id: 1,
  publicData: {
    asset: {
      name: "Test NFT",
      description: "Test description",
      attributes: [],
      image_url: "test.jpg",
      animation_url: "",
      animation_details: null,
    },
    instanceAllowlist: { merkleTreeId: 1 },
  },
  ...overrides,
});

const createMockClaim = (overrides = {}) => ({
  instanceId: 1,
  total: 100,
  totalMax: 1000,
  remaining: 900,
  cost: 50000000000000000, // 0.05 ETH in wei
  costWei: 50000000000000000n,
  startDate: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
  endDate: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
  status: "active",
  phase: "Public Phase",
  isFetching: false,
  isFinalized: false,
  ...overrides,
});

const createMockClaimState = (overrides = {}) => ({
  claim: createMockClaim(overrides),
  isFetching: false,
});

const defaultProps = {
  title: "Test Meme",
  contract: "0x33FD426905F149f8376e227d0C9D3340AaD17aF1",
  chain: { id: 1 } as any,
  proxy: "0x2",
  abi: {},
  mintMetadata: {
    tokenId: 123,
    metadata: {
      name: "Test NFT",
      description: "Test description",
      attributes: [],
      image_url: "test.jpg",
      animation_url: "",
      animation_details: null,
    },
  },
  mint_date: {
    toMillis: jest.fn(() => Date.now()),
    toSeconds: jest.fn(() => Date.now() / 1000),
    toDate: jest.fn(() => new Date()),
    toLocaleDateTimeString: jest.fn(() => "2023-01-01 12:00"),
    toIsoDateString: jest.fn(() => "2023-01-01"),
    toIsoTimeString: jest.fn(() => "12:00:00 UTC"),
  } as any, // Mock Time object
};

afterEach(() => {
  jest.clearAllMocks();
});

describe("Basic Functionality", () => {
  test("shows error message when hook reports error", async () => {
    let called = false;
    useManifoldClaim.mockImplementation(({ onError }: any) => {
      if (!called) {
        called = true;
        onError();
      }
      return undefined;
    });

    render(<ManifoldMinting {...defaultProps} />);
    await screen.findByText("Error fetching mint information");
  });

  test("shows loading state initially", () => {
    useManifoldClaim.mockReturnValue(undefined);
    mockFetch.mockImplementation(() => new Promise(() => {})); // Never resolves

    render(<ManifoldMinting {...defaultProps} />);
    expect(screen.getByText("Retrieving Mint information")).toBeInTheDocument();
  });

  test("renders basic NFT information when data is available", async () => {
    useManifoldClaim.mockReturnValue(createMockClaimState());
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(createMockManifoldInstance()),
    });

    render(<ManifoldMinting {...defaultProps} />);

    expect(screen.getByRole("link", { name: "Test NFT" })).toHaveAttribute(
      "href",
      "/memes/123"
    );

    // Wait for the NFT info to load and display
    await waitFor(
      () => {
        expect(screen.getByText("Test NFT")).toBeInTheDocument();
      },
      { timeout: 3000 }
    );
  });
});

describe("Component Structure", () => {
  test("renders child components when data is available", async () => {
    useManifoldClaim.mockReturnValue(createMockClaimState());
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(createMockManifoldInstance()),
    });

    render(<ManifoldMinting {...defaultProps} />);

    // Wait for data to load
    await waitFor(
      () => {
        expect(screen.getByText("Test NFT")).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    // Check that child components are rendered
    expect(screen.getByTestId("image")).toBeInTheDocument();
    expect(screen.getByTestId("nft-attributes")).toBeInTheDocument();
    expect(screen.getByTestId("widget")).toBeInTheDocument();
  });

  test("displays edition size and pricing information", async () => {
    useManifoldClaim.mockReturnValue(
      createMockClaimState({
        total: 100,
        totalMax: 1000,
        remaining: 900,
        cost: 50000000000000000, // 0.05 ETH in wei
      })
    );

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(createMockManifoldInstance()),
    });

    render(<ManifoldMinting {...defaultProps} />);

    await waitFor(
      () => {
        expect(screen.getByText("Test NFT")).toBeInTheDocument();
        expect(screen.getAllByText(/^100 \/ 1,000/).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/^0\.05000 Ξ/).length).toBeGreaterThan(0);
        const helpers = require("@/helpers/Helpers");
        expect(helpers.fromGWEI).toHaveBeenCalled();
      },
      { timeout: 3000 }
    );
  });
});

describe("Mint artwork source", () => {
  const metadataAnimation = "https://arweave.net/original-film";
  const videoMetadata = {
    ...defaultProps.mintMetadata,
    metadata: {
      ...defaultProps.mintMetadata.metadata,
      animation_url: metadataAnimation,
      animation_details: { format: "MP4" },
    },
  };
  const artworkProps = {
    ...defaultProps,
    abi: [],
    mintMetadata: videoMetadata,
  } satisfies ComponentProps<typeof ManifoldMinting>;

  const renderedArtwork = () => {
    const props = jest.mocked(NFTImage).mock.calls.at(-1)?.[0];
    expect(props).toBeDefined();
    return props?.nft;
  };

  beforeEach(() => {
    useManifoldClaim.mockReturnValue(createMockClaimState());
  });

  it("retains the original artwork behind the indexed image and drops old URLs on change", () => {
    const { rerender } = render(
      <ManifoldMinting
        {...artworkProps}
        imageSrc="original.png"
        scaledSrc="scaled.webp"
      />
    );
    expect(renderedArtwork()).toMatchObject({
      image: "original.png",
      scaled: "scaled.webp",
      metadata: videoMetadata.metadata,
    });
    rerender(
      <ManifoldMinting
        {...artworkProps}
        mintMetadata={{ ...videoMetadata, tokenId: 124 }}
      />
    );
    expect(renderedArtwork()?.image).toBe(videoMetadata.metadata.image_url);
    expect(renderedArtwork()?.scaled).toBe("");
  });
  it("uses the API animation and updates it when the mint changes", () => {
    const firstAnimation = "https://cdn.example/videos/123.MP4";
    const nextAnimation = "https://cdn.example/videos/124.MP4";
    const { rerender } = render(
      <ManifoldMinting {...artworkProps} animationSrc={firstAnimation} />
    );

    expect(getResolvedAnimationSrc(renderedArtwork())).toBe(firstAnimation);

    rerender(
      <ManifoldMinting
        {...artworkProps}
        mintMetadata={{ ...videoMetadata, tokenId: 124 }}
        animationSrc={nextAnimation}
      />
    );

    expect(getResolvedAnimationSrc(renderedArtwork())).toBe(nextAnimation);
    expect(renderedArtwork()?.id).toBe(124);
  });

  it.each([undefined, null, "", "   "])(
    "uses token metadata when the API animation is %p",
    (animationSrc) => {
      render(<ManifoldMinting {...artworkProps} animationSrc={animationSrc} />);

      expect(getResolvedAnimationSrc(renderedArtwork())).toBe(
        metadataAnimation
      );
    }
  );

  it("keeps interactive HTML artwork on its metadata source", () => {
    render(
      <ManifoldMinting
        {...artworkProps}
        mintMetadata={{
          ...videoMetadata,
          metadata: {
            ...videoMetadata.metadata,
            animation_details: { format: "HTML" },
          },
        }}
        animationSrc="https://cdn.example/videos/123.MP4"
      />
    );

    expect(getResolvedAnimationSrc(renderedArtwork())).toBe(metadataAnimation);
  });
});

describe("Purchasing visibility", () => {
  const visibility = jest.mocked(useNftPurchasingVisibility);
  const widget = jest.mocked(ManifoldMintingWidget);

  afterEach(() => {
    visibility.mockImplementation(() => ({
      hideNftPurchasing: false,
      shouldRedirect: false,
      reservesNftPurchasingSpace: false,
    }));
  });

  it("never mounts the mint widget or a fee from it on restricted iOS", () => {
    visibility.mockImplementation(() => ({
      hideNftPurchasing: true,
      shouldRedirect: true,
      reservesNftPurchasingSpace: false,
    }));
    useManifoldClaim.mockReturnValue(createMockClaimState());

    render(
      <ManifoldMinting
        {...defaultProps}
        abi={[]}
        mintMetadata={{ tokenId: 123, metadata: {} }}
      />
    );

    expect(widget).not.toHaveBeenCalled();
    expect(screen.queryByTestId("widget")).not.toBeInTheDocument();
    expect(
      screen.getByText("Manifold Fee (Public)").closest("tr")
    ).toHaveTextContent("Manifold Fee (Public)-");
  });
});
