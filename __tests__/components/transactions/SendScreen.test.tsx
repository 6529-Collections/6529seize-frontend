import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import SendScreen from "@/components/transactions/SendScreen";
import { mismatch } from "@/lib/chain-transactions/checkedRegistry";
import type { Quote } from "@/lib/chain-transactions/flow";

const mockFrom = `0x${"11".repeat(20)}`;
const mockTo = `0x${"22".repeat(20)}`;
const mockUnit = 10n ** 18n;
const mockQuote = jest.fn<Promise<Quote>, []>();
const mockDraft = jest.fn<Promise<never>, []>();

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("wagmi", () => ({ useConfig: () => ({}) }));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
jest.mock("@/components/transactions/useTxBase", () => ({
  ...jest.requireActual("@/components/transactions/useTxBase"),
  useTxBase: () => ({
    ready: true,
    open: true,
    wallet: mockFrom,
    connected: mockFrom,
    network: { data: `0x${"aa".repeat(32)}` },
    identity: { data: { wallets: [mockFrom, mockTo] } },
    ops: { data: { currencyAsset: `0x${"bb".repeat(32)}`, names: new Set() } },
  }),
  useAccountLookup: () => ({}),
  useHeld: () => ({ data: null }),
  useEarlierWaiting: () => null,
}));
jest.mock("@/lib/chain-identity/state", () => ({
  ...jest.requireActual("@/lib/chain-identity/state"),
  readWalletBalance: async () => 200n * mockUnit,
}));
jest.mock("@/lib/chain-transactions/reads", () => ({
  ...jest.requireActual("@/lib/chain-transactions/reads"),
  readCovers: async () => [],
  readWalletRules: async () => null,
}));
jest.mock("@/lib/chain-transactions/flow", () => ({
  ...jest.requireActual("@/lib/chain-transactions/flow"),
  quote: () => mockQuote(),
  draftChecked: () => mockDraft(),
}));

const quote = (most: bigint): Quote => ({
  about: most,
  most,
  maxWork: 100n,
  cover: null,
});

const sign = () => screen.getByRole("button", { name: "Sign and send" });
const card = "Check these in your wallet before you sign";

async function tryTransfer() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  mockDraft.mockRejectedValueOnce(
    mismatch("its fee limit is higher than this page showed")
  );
  render(
    <QueryClientProvider client={client}>
      <SendScreen />
    </QueryClientProvider>
  );
  fireEvent.change(await screen.findByLabelText("To"), {
    target: { value: mockTo },
  });
  fireEvent.change(screen.getByLabelText("Amount"), {
    target: { value: "100" },
  });
  await screen.findByText("About 101 $fake6529");
  fireEvent.click(sign());
  expect(screen.getAllByText(card)).toHaveLength(1);
  expect(screen.getByText(/Compare the lines above/)).toBeInTheDocument();
  return screen.findByRole("alert");
}

describe("a transfer whose draft exceeds the displayed fee limit", () => {
  it("refreshes the fee and keeps the limit separate from the total", async () => {
    mockQuote
      .mockResolvedValueOnce(quote(mockUnit))
      .mockResolvedValueOnce(quote(2n * mockUnit));
    const notice = await tryTransfer();
    await waitFor(() =>
      expect(notice).toHaveTextContent(
        "Try again. Fee limit At most 2 $fake6529"
      )
    );
    expect(screen.getByText("About 102 $fake6529")).toBeInTheDocument();
    expect(screen.getAllByText(card)).toHaveLength(1);
    expect(sign()).toBeEnabled();
  });

  it("discards the cached total and blocks signing if the fee refresh fails", async () => {
    mockQuote
      .mockResolvedValueOnce(quote(mockUnit))
      .mockRejectedValueOnce(new Error("offline"));
    const notice = await tryTransfer();
    await waitFor(() =>
      expect(notice).toHaveTextContent("didn't say what the fee is")
    );
    expect(screen.queryByText("About 101 $fake6529")).not.toBeInTheDocument();
    expect(screen.queryByText(card)).not.toBeInTheDocument();
    expect(sign()).toBeDisabled();
  });
});
