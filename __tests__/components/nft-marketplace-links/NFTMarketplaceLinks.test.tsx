import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import NFTMarketplaceLinks from "@/components/nft-marketplace-links/NFTMarketplaceLinks";
import { render, screen, within } from "@testing-library/react";
import type { ImgHTMLAttributes } from "react";

type MockImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  readonly unoptimized?: boolean;
};

jest.mock("next/image", () => ({
  __esModule: true,
  default: ({ unoptimized, ...props }: MockImageProps) => (
    <img alt={props.alt ?? ""} {...props} data-unoptimized={unoptimized} />
  ),
}));

jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: () => false,
}));

jest.mock("react-tooltip", () => ({
  Tooltip: ({ id, content }: { id: string; content: string }) => (
    <div data-testid={`tooltip-${id}`}>{content}</div>
  ),
}));

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));
describe("NFTMarketplaceLinks", () => {
  afterEach(() => {
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  });
  it("localizes the link name while preserving the marketplace and token destination", () => {
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    render(<NFTMarketplaceLinks contract="0xabc" id={17} />);
    expect(
      screen.getByRole("link", { name: "Ouvrir OpenSea" })
    ).toHaveAttribute("href", "https://opensea.io/assets/ethereum/0xabc/17");
  });
  it("adds react-tooltip triggers to marketplace icon links", () => {
    render(<NFTMarketplaceLinks contract="0xabc" id={1} />);

    const openSeaLink = screen.getByRole("link", { name: "Open OpenSea" });
    expect(
      within(openSeaLink).getByRole("img", { name: "OpenSea" })
    ).toBeVisible();
    expect(openSeaLink).toHaveAttribute("target", "_blank");
    expect(openSeaLink).toHaveAttribute("rel", "noopener noreferrer");
    const tooltipId = openSeaLink.getAttribute("data-tooltip-id");

    expect(tooltipId).not.toBeNull();
    if (!tooltipId) {
      throw new Error("Expected OpenSea tooltip id");
    }

    expect(screen.getByTestId(`tooltip-${tooltipId}`)).toHaveTextContent(
      "OpenSea"
    );
  });
});
