import { render, screen } from "@testing-library/react";

import { RaiseAction } from "@/components/stream-sepolia/EditionRaiseAction";
import type { EditionBidRow, EditionDetail } from "@/lib/stream/reads";

let mockHideNftPurchasing = false;

jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: () => ({
    hideNftPurchasing: mockHideNftPurchasing,
    shouldRedirect: false,
    reservesNftPurchasingSpace: false,
  }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/lib/stream/editions", () => ({
  raiseTargetStep: () => 1,
  unitsByStepFrom: () => [],
}));
jest.mock("@/lib/stream/streamTx", () => ({ streamTx: jest.fn() }));
jest.mock("@/components/stream-sepolia/TxAction", () => ({
  TxAction: ({ label }: { readonly label: string }) => <button type="button">{label}</button>,
}));

const detail = {
  prices: [10n ** 16n, 2n * 10n ** 16n],
  lowStep: 0,
  unitsByStep: [],
  sale: { maxCount: 10n, terms: { marginShare: 0 } },
  auctionAddress: "0x0000000000000000000000000000000000000001",
  saleId: 1n,
} as unknown as EditionDetail;
const bid = { bidId: 7n, step: 0, quantity: 2 } as unknown as EditionBidRow;

describe("RaiseAction", () => {
  afterEach(() => {
    mockHideNftPurchasing = false;
  });

  it("offers the raise where NFT purchasing is shown", () => {
    render(<RaiseAction detail={detail} bid={bid} />);
    expect(screen.getByRole("button", { name: /Raise to/ })).toBeInTheDocument();
  });

  it("shows no raise in the iOS app, where NFT purchasing is hidden", () => {
    mockHideNftPurchasing = true;
    render(<RaiseAction detail={detail} bid={bid} />);
    expect(screen.queryByRole("button", { name: /Raise to/ })).not.toBeInTheDocument();
  });
});
