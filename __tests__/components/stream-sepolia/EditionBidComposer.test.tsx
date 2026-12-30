import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

import { BidComposer } from "@/components/stream-sepolia/EditionBidComposer";
import type { EditionDetail } from "@/lib/stream/reads";

const mockQuote = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/stream/reads", () => ({
  quoteEditionBid: (...args: unknown[]) => mockQuote(...args),
}));
jest.mock("@/lib/stream/streamTx", () => ({
  streamTx: (...args: unknown[]) => mockTransaction(...args),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/components/stream-sepolia/OneOfOnePanel", () => ({ CARD: "", LABEL: "" }));
jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  WalletGate: ({ children }: { readonly children: ReactNode }) => children,
  useStreamWallet: () => ({ address: "0x1111111111111111111111111111111111111111" }),
}));
jest.mock("@/components/stream-sepolia/TxAction", () => ({
  TxAction: ({ label, disabled, request }: {
    readonly label: string;
    readonly disabled: boolean;
    readonly request: () => unknown;
  }) => <button type="button" disabled={disabled} onClick={() => request()}>{label}</button>,
}));

const price = 10n ** 17n;
const auctionAddress = "0x2222222222222222222222222222222222222222";

function detail(maxCount: number): EditionDetail {
  return {
    auctionAddress,
    editionsToken: "0x3333333333333333333333333333333333333333",
    saleId: 42n,
    sale: {
      status: 1,
      maxCount,
      terms: { basePrice: price, marginShare: 0, softWindow: 600 },
      feeShare: 0,
      bidCount: 0,
      liveUnits: 0,
    },
    endTimes: {
      oneOfOneEnd: 0n,
      closeAt: 0n,
      softEnd: 0n,
      endTime: 0n,
      backstop: 0n,
      oneOfOneState: 0,
      biddingOpen: true,
    },
    clearing: null,
    prices: [price],
    unitsByStep: [0n],
    lowStep: 0,
    abandonable: false,
    contractPaused: false,
    bids: [],
    openedCap: maxCount,
    minted: 0n,
    sealedMaximum: null,
  };
}

function composer(maxCount: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { rerender } = render(<BidComposer detail={detail(maxCount)} />, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  const field = screen.getByLabelText("Editions");
  return {
    field,
    enter: (value: string) => fireEvent.change(field, { target: { value } }),
    fewer: screen.getByRole("button", { name: "One fewer" }),
    more: screen.getByRole("button", { name: "One more" }),
    bid: screen.getByRole("button", { name: "Bid" }),
    updateCap: (cap: number) => rerender(<BidComposer detail={detail(cap)} />),
  };
}

beforeEach(() => {
  mockQuote.mockReset().mockResolvedValue({ unitsWon: 1n });
  mockTransaction.mockReset();
});

it("withholds the quote, total and bid until the buyer corrects an oversized quantity", async () => {
  const { field, enter, fewer, more, bid } = composer(10);
  expect(field).toHaveAccessibleDescription("Editions: up to 10");
  await screen.findByText(/If bidding closed now/);
  mockQuote.mockClear();

  enter("11");
  expect(field).toHaveValue("11");
  expect(field).toBeInvalid();
  expect(more).toBeDisabled();
  expect(screen.queryByText(/If bidding closed now/)).not.toBeInTheDocument();
  expect(screen.queryByText(/You send/)).not.toBeInTheDocument();
  expect(bid).toBeDisabled();
  fireEvent.click(bid);
  expect(mockTransaction).not.toHaveBeenCalled();
  expect(mockQuote).not.toHaveBeenCalled();

  fireEvent.click(fewer);
  expect(field).toHaveValue("10");
  expect(field).toBeValid();
  expect(more).toBeDisabled();
  fireEvent.click(more);
  await waitFor(() => expect(mockQuote).toHaveBeenLastCalledWith(auctionAddress, 42n, 0, 10));
  fireEvent.click(bid);
  expect(mockTransaction).toHaveBeenCalledWith(
    expect.objectContaining({ functionName: "bid", args: [42n, 0n, 10n], value: price * 10n })
  );
});

it("keeps keyboard focus in the form when either quantity button reaches its limit", async () => {
  const user = userEvent.setup();
  const { field, fewer, more, bid } = composer(3);
  more.focus();
  await user.keyboard("{Enter}");
  expect(more).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(more).toBeDisabled();
  expect(field).toHaveFocus();
  await user.tab();
  expect(bid).toHaveFocus();

  fewer.focus();
  await user.keyboard(" ");
  expect(fewer).toHaveFocus();
  await user.keyboard(" ");
  expect(fewer).toBeDisabled();
  expect(field).toHaveFocus();
});

it("revalidates the visible draft when the sale limit changes", () => {
  const { field, enter, updateCap, more, bid } = composer(10);
  enter("8");
  updateCap(3);
  expect(field).toHaveValue("8");
  expect(field).toHaveAccessibleDescription("Editions: up to 3");
  expect(bid).toBeDisabled();
  enter("2");
  fireEvent.click(more);
  expect(field).toHaveValue("3");
  expect(more).toBeDisabled();
  updateCap(10);
  expect(field).toHaveValue("3");
  expect(more).toBeEnabled();
  expect(bid).toBeEnabled();
});

it.each([0, 25_000])("keeps the 10,000 form limit when maxCount is %i", (cap) => {
  const { field, enter, more, bid } = composer(cap);
  enter("9999");
  fireEvent.click(more);
  expect(field).toHaveValue("10000");
  expect(more).toBeDisabled();
  expect(bid).toBeEnabled();
  enter("10001");
  expect(bid).toBeDisabled();
});

it("disables both controls for a one-copy sale and rejects malformed quantities", () => {
  const { enter, fewer, more, bid } = composer(1);
  expect(fewer).toBeDisabled();
  expect(more).toBeDisabled();
  for (const value of ["", "0", "1.5", "1e2", "-1", "9".repeat(400)]) {
    enter(value);
    expect(bid).toBeDisabled();
  }
});
