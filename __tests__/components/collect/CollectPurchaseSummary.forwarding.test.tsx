import { render, screen } from "@testing-library/react";
import CollectPurchaseSummary from "@/components/collect/CollectPurchaseSummary";
import type { CollectPurchaseReviewView } from "@/components/collect/collect.types";

let mockForwarded = false;
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockForwarded,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

const purchase = {
  amounts: {
    purchaseWei: "1000000000000000000",
    networkFeeCapWei: "2000000000000000",
    maximumTotalWei: "1002000000000000000",
  },
  currency: "ETH",
  artworkLabel: "The Memes #7",
  quantity: "1",
  payerAddress: "0x1111111111111111111111111111111111111111",
  recipientAddress: "0x1111111111111111111111111111111111111111",
  recipientInProfile: true,
  netWei: "920000000000000000",
  fees: [],
  approvalFeeCaps: [],
  contractFacts: [],
} as unknown as CollectPurchaseReviewView;

describe("CollectPurchaseSummary fee wording", () => {
  it("states the reviewed cap and maximum on the web", () => {
    mockForwarded = false;
    render(<CollectPurchaseSummary purchase={purchase} title="The Memes #7" />);
    expect(screen.getByText("Network fee cap")).toBeInTheDocument();
    expect(screen.getByText("Maximum total")).toBeInTheDocument();
  });

  it("calls them estimates when 6529 Desktop's browser wallet sets the fee", () => {
    mockForwarded = true;
    render(<CollectPurchaseSummary purchase={purchase} title="The Memes #7" />);
    expect(screen.getByText("Estimated network fee")).toBeInTheDocument();
    expect(screen.getByText("Estimated total")).toBeInTheDocument();
    expect(screen.queryByText("Maximum total")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Your wallet sets the final network fee/)
    ).toBeInTheDocument();
  });
});
