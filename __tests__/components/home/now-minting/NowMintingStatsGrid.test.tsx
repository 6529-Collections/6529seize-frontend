import NowMintingStatsGrid from "@/components/home/now-minting/NowMintingStatsGrid";
import { render, screen } from "@testing-library/react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

const mockClaim = {
  total: 1234,
  totalMax: 2345,
  isDropComplete: false,
  isFinalized: false,
  status: "active",
  costWei: 123456000000000000n,
  remaining: 1111,
};
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: { consolidation_key: "demo" } }),
}));
jest.mock("@/hooks/useDropForgeManifoldClaim", () => ({
  useDropForgeManifoldClaim: () => ({ claim: mockClaim, isError: false }),
}));
jest.mock("@/components/drop-forge/drop-forge-config", () => ({
  useDropForgeMintingConfig: () => ({}),
}));
jest.mock("@/hooks/useNftBalance", () => ({
  useNftBalance: () => ({ balance: 1042, isLoading: false }),
}));
jest.mock("react-tooltip", () => ({
  Tooltip: ({ content }: { readonly content: string }) => (
    <span>{content}</span>
  ),
}));

describe("NowMintingStatsGrid", () => {
  it("renders selected-language prices, status and edition counts including the balance tooltip", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("de-DE");
    const { rerender } = render(
      <NowMintingStatsGrid nftId={1} floorPrice={1.0452999} />
    );
    expect(screen.getByText("1.234/2.345")).toBeVisible();
    expect(screen.getByText("1.042")).toBeVisible();
    expect(screen.getByText("Gesammelt ×1.042")).toBeVisible();
    expect(screen.getByText("Aktiv")).toBeVisible();
    expect(screen.getByText("1,0453 ETH")).toBeVisible();
    expect(screen.getByText("0,12346 ETH")).toBeVisible();
    mockClaim.isDropComplete = true;
    rerender(<NowMintingStatsGrid nftId={1} floorPrice={0} />);
    expect(screen.getByText("1.234")).toBeVisible();
    expect(screen.getByText("Beendet")).toBeVisible();
    expect(screen.getByText("nicht verfügbar")).toBeVisible();
    mockClaim.remaining = 0;
    rerender(<NowMintingStatsGrid nftId={1} floorPrice={0} />);
    expect(screen.getByText("Ausverkauft")).toBeVisible();
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    rerender(<NowMintingStatsGrid nftId={1} floorPrice={0} />);
    expect(screen.getByText("Sold Out")).toBeVisible();
    expect(screen.getByText("N/A")).toBeVisible();
    expect(screen.getByText("0.12346 ETH")).toBeVisible();
  });
});
