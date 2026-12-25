import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

import { BidComposer } from "@/components/stream-sepolia/EditionBidComposer";
import type { EditionDetail } from "@/lib/stream/reads";

const mockQuoteEditionBid = jest.fn();
const mockStreamTx = jest.fn();

jest.mock("@/lib/stream/reads", () => ({
  quoteEditionBid: (...args: unknown[]) => mockQuoteEditionBid(...args),
}));

jest.mock("@/lib/stream/streamTx", () => ({
  streamTx: (...args: unknown[]) => mockStreamTx(...args),
}));

jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  WalletGate: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
  useStreamWallet: () => ({
    address: "0x1111111111111111111111111111111111111111",
    connected: true,
    onSepolia: true,
  }),
}));

jest.mock("@/components/stream-sepolia/TxAction", () => ({
  TxAction: ({
    label,
    disabled,
    request,
  }: {
    readonly label: string;
    readonly disabled?: boolean;
    readonly request: () => unknown;
  }) => (
    <button type="button" disabled={disabled} onClick={() => request()}>
      {label}
    </button>
  ),
}));

function makeDetail(maxCount: number): EditionDetail {
  return {
    auctionAddress: "0x2222222222222222222222222222222222222222",
    editionsToken: "0x3333333333333333333333333333333333333333",
    saleId: 42n,
    sale: {
      status: 1,
      maxCount,
      terms: {
        basePrice: 100_000_000_000_000_000n,
        marginShare: 0,
        softWindow: 600,
      },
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
    prices: [100_000_000_000_000_000n, 200_000_000_000_000_000n],
    unitsByStep: [0n, 0n],
    lowStep: 0,
    abandonable: false,
    contractPaused: false,
    bids: [],
    openedCap: maxCount,
    minted: 0n,
    sealedMaximum: null,
  };
}

function renderComposer(detail: EditionDetail) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <BidComposer detail={detail} />
    </QueryClientProvider>
  );
  return {
    ...result,
    rerenderDetail: (nextDetail: EditionDetail) =>
      result.rerender(
        <QueryClientProvider client={queryClient}>
          <BidComposer detail={nextDetail} />
        </QueryClientProvider>
      ),
  };
}

describe("BidComposer quantity bounds", () => {
  beforeEach(() => {
    mockQuoteEditionBid.mockReset();
    mockStreamTx.mockReset();
    mockQuoteEditionBid.mockImplementation(
      async (_auction: unknown, _saleId: unknown, _step: unknown, quantity: number) => ({
        unitsWon: BigInt(quantity),
      })
    );
  });

  it("caps typed and stepped quantities to maxCount on a capped edition sale", async () => {
    renderComposer(makeDetail(5));

    const qtyInput = screen.getByLabelText("Editions") as HTMLInputElement;
    const moreButton = screen.getByRole("button", { name: "One more" });
    const fewerButton = screen.getByRole("button", { name: "One fewer" });

    expect(qtyInput.value).toBe("1");
    expect(fewerButton).toBeDisabled();
    expect(moreButton).toBeEnabled();

    for (let i = 0; i < 6; i += 1) {
      fireEvent.click(moreButton);
    }

    expect(qtyInput.value).toBe("5");
    expect(moreButton).toBeDisabled();
    expect(fewerButton).toBeEnabled();

    fireEvent.click(fewerButton);
    expect(qtyInput.value).toBe("4");
    expect(moreButton).toBeEnabled();

    fireEvent.change(qtyInput, { target: { value: "50" } });
    expect(qtyInput.value).toBe("5");
    expect(moreButton).toBeDisabled();

    await waitFor(() => {
      expect(mockQuoteEditionBid).toHaveBeenLastCalledWith(
        "0x2222222222222222222222222222222222222222",
        42n,
        0,
        5
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Bid" }));
    expect(mockStreamTx).toHaveBeenCalledWith(
      expect.objectContaining({
        functionName: "bid",
        args: [42n, 0n, 5n],
        value: 500_000_000_000_000_000n,
      })
    );
  });

  it("shows the sale cap and explains when a typed quantity is lowered to it", () => {
    const { rerenderDetail } = renderComposer(makeDetail(5));
    const lowered = "The most you can bid for is 5. The quantity was changed to 5.";
    const qtyInput = screen.getByLabelText("Editions");

    expect(qtyInput).toHaveAccessibleDescription("Editions: up to 5");
    fireEvent.change(qtyInput, { target: { value: "5" } });
    expect(screen.queryByText(lowered)).not.toBeInTheDocument();

    fireEvent.change(qtyInput, { target: { value: "50" } });
    expect(screen.getByText(lowered).closest("[aria-live='polite']")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "One fewer" }));
    expect(screen.queryByText(lowered)).not.toBeInTheDocument();

    fireEvent.change(qtyInput, { target: { value: "50" } });
    expect(screen.getByText(lowered)).toBeInTheDocument();
    rerenderDetail(makeDetail(10));
    expect(screen.queryByText(/The quantity was changed/)).not.toBeInTheDocument();
    expect(qtyInput).toHaveAccessibleDescription("Editions: up to 10");
  });

  it("shows no sale cap on an uncapped sale but explains the 10,000 limit when it applies", () => {
    renderComposer(makeDetail(0));
    const qtyInput = screen.getByLabelText("Editions");

    expect(screen.queryByText(/up to/)).not.toBeInTheDocument();
    fireEvent.change(qtyInput, { target: { value: "25000" } });
    expect(
      screen.getByText("The most you can bid for is 10,000. The quantity was changed to 10,000.")
    ).toBeInTheDocument();
  });

  it("disables both quantity stepper buttons when maxCount is 1", () => {
    renderComposer(makeDetail(1));

    const qtyInput = screen.getByLabelText("Editions") as HTMLInputElement;
    const moreButton = screen.getByRole("button", { name: "One more" });
    const fewerButton = screen.getByRole("button", { name: "One fewer" });

    expect(qtyInput.value).toBe("1");
    expect(fewerButton).toBeDisabled();
    expect(moreButton).toBeDisabled();
  });

  it("keeps the 10,000 UI cap for uncapped edition sales (maxCount === 0)", () => {
    renderComposer(makeDetail(0));

    const qtyInput = screen.getByLabelText("Editions") as HTMLInputElement;
    const moreButton = screen.getByRole("button", { name: "One more" });

    fireEvent.change(qtyInput, { target: { value: "50" } });
    expect(qtyInput.value).toBe("50");
    expect(moreButton).toBeEnabled();

    fireEvent.click(moreButton);
    expect(qtyInput.value).toBe("51");

    fireEvent.change(qtyInput, { target: { value: "25000" } });
    expect(qtyInput.value).toBe("10000");
    expect(moreButton).toBeDisabled();
  });

  it("clamps to 10,000 when maxCount exceeds the UI cap", () => {
    renderComposer(makeDetail(25_000));

    const qtyInput = screen.getByLabelText("Editions") as HTMLInputElement;
    const moreButton = screen.getByRole("button", { name: "One more" });

    fireEvent.change(qtyInput, { target: { value: "20000" } });
    expect(qtyInput.value).toBe("10000");
    expect(moreButton).toBeDisabled();
  });

  it("clamps an existing quantity if maxCount shrinks on rerender and does not resurface it if maxCount later increases", () => {
    const { rerenderDetail } = renderComposer(makeDetail(10));

    const qtyInput = screen.getByLabelText("Editions") as HTMLInputElement;
    const moreButton = screen.getByRole("button", { name: "One more" });

    fireEvent.change(qtyInput, { target: { value: "8" } });
    expect(qtyInput.value).toBe("8");
    expect(moreButton).toBeEnabled();

    rerenderDetail(makeDetail(3));
    expect(qtyInput.value).toBe("3");
    expect(moreButton).toBeDisabled();

    rerenderDetail(makeDetail(10));
    expect(qtyInput.value).toBe("3");
    expect(moreButton).toBeEnabled();
  });
});
