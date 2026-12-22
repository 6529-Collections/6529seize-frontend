import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import NowMintingDetails from "@/components/home/now-minting/NowMintingDetails";
import type { LatestMeme } from "@/services/api/memes-latest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type LatestDropNextMintSubscribeMockProps = {
  statusSource?: "none" | "upcoming";
  tokenId?: number;
};

const mockLatestDropNextMintSubscribe = jest.fn(
  (props: LatestDropNextMintSubscribeMockProps) => (
    <div
      data-testid="subscribe-section"
      data-token-id={props.tokenId}
      data-status-source={props.statusSource}
    />
  )
);

const mockLatestDropAllowlistStatus = jest.fn(
  ({ tokenId }: { readonly tokenId: number }) => (
    <div data-testid="allowlist-status" data-token-id={tokenId} />
  )
);

jest.mock("next/link", () => {
  const { mockNextLinkComponent } = jest.requireActual(
    "@/__tests__/utils/nextLinkMock"
  );

  return {
    __esModule: true,
    default: mockNextLinkComponent,
  };
});

jest.mock("@/components/home/now-minting/NowMintingHeader", () => ({
  __esModule: true,
  default: () => <div data-testid="header" />,
}));

jest.mock("@/components/home/now-minting/NowMintingStatsGrid", () => ({
  __esModule: true,
  default: () => <div data-testid="stats-grid" />,
}));

jest.mock("@/components/the-memes/MemePageMainStageSubmissionLink", () => ({
  __esModule: true,
  default: () => <div data-testid="main-stage-submission" />,
}));

jest.mock("@/components/home/now-minting/LatestDropNextMintSubscribe", () => ({
  __esModule: true,
  default: (props: LatestDropNextMintSubscribeMockProps) =>
    mockLatestDropNextMintSubscribe(props),
}));

jest.mock("@/components/home/now-minting/LatestDropAllowlistStatus", () => ({
  __esModule: true,
  default: ({ tokenId }: { readonly tokenId: number }) =>
    mockLatestDropAllowlistStatus({ tokenId }),
}));

jest.mock("@/components/home/now-minting/NowMintingCountdown", () => ({
  __esModule: true,
  default: () => <div data-testid="countdown" />,
}));

const baseNft = {
  id: 667,
  name: "All the roads lead to OM",
  artist: "Lapis Light",
  artist_seize_handle: "lapislight",
  mint_date: "2026-03-01T00:00:00.000Z",
  floor_price: 1.23456,
  collection: "The Memes",
  season: 1,
  metadata: {},
} as LatestMeme;

describe("NowMintingDetails", () => {
  beforeEach(() => {
    mockLatestDropNextMintSubscribe.mockClear();
    mockLatestDropAllowlistStatus.mockClear();
  });

  it("uses a native disclosure and exposes focusable edition links when opened", async () => {
    const user = userEvent.setup();
    render(<NowMintingDetails nft={baseNft} />);

    const toggle = screen.getByText("Edition Details").closest("summary");
    const disclosure = toggle?.closest("details");
    expect(toggle).not.toBeNull();
    expect(disclosure).not.toHaveAttribute("open");

    await user.click(toggle!);
    expect(disclosure).toHaveAttribute("open");
    const distributionLink = screen.getByRole("link", { name: "View" });
    expect(distributionLink).toHaveAttribute(
      "href",
      "/the-memes/667/distribution"
    );

    distributionLink.focus();
    expect(distributionLink).toHaveFocus();
    await user.click(toggle!);
    expect(disclosure).not.toHaveAttribute("open");
  });

  it("omits the season when it is unavailable in the latest card response", () => {
    render(<NowMintingDetails nft={{ ...baseNft, season: null }} />);

    expect(screen.getByText("Collection")).toBeInTheDocument();
    expect(screen.queryByText("Season")).not.toBeInTheDocument();
  });

  it("omits file metadata rows when media metadata is missing", () => {
    render(
      <NowMintingDetails
        nft={
          {
            ...baseNft,
            metadata: {},
          } as any
        }
      />
    );

    expect(screen.queryByText("File type")).not.toBeInTheDocument();
    expect(screen.queryByText("Dimensions")).not.toBeInTheDocument();
    expect(screen.getByText("Collection")).toBeInTheDocument();
    expect(screen.getByText("Season")).toBeInTheDocument();
    expect(screen.getByTestId("subscribe-section")).toHaveAttribute(
      "data-token-id",
      "667"
    );
    expect(screen.getByTestId("subscribe-section")).toHaveAttribute(
      "data-status-source",
      "none"
    );
    expect(screen.getByTestId("allowlist-status")).toHaveAttribute(
      "data-token-id",
      "667"
    );
    expect(screen.getByTestId("main-stage-submission")).toBeInTheDocument();
  });

  it("follows the chosen locale for edition dimensions", () => {
    const nft = {
      ...baseNft,
      metadata: { image_details: { width: 1920, height: 1080 } },
    };
    render(
      <RouteLanguageContext.Provider value="de-DE">
        <NowMintingDetails nft={nft} />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByText("1.920 x 1.080")).toBeInTheDocument();
  });

  it("renders file metadata rows when image metadata is present", () => {
    render(
      <NowMintingDetails
        nft={
          {
            ...baseNft,
            metadata: {
              image_details: {
                format: "PNG",
                width: 1200,
                height: 800,
              },
            },
          } as any
        }
      />
    );

    expect(screen.getByText("File type")).toBeInTheDocument();
    expect(screen.getByText("PNG")).toBeInTheDocument();
    expect(screen.getByText("Dimensions")).toBeInTheDocument();
    expect(screen.getByText("1,200 x 800")).toBeInTheDocument();
  });
});
