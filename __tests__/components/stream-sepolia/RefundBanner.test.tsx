import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { CURRENCY_ETH } from "@6529-collections/stream-sdk";

import { RefundBanner } from "@/components/stream-sepolia/RefundBanner";
import { getStreamInstance } from "@/lib/stream/instances";
import type { StreamTxRequest } from "@/lib/stream/streamTx";

const mockRead = jest.fn();
const mockRequest = jest.fn();
const mockViewer = "0x0000000000000000000000000000000000000529";
let mockAmounts = { english: 0n, edition: 0n, independentEdition: 0n };
let mockFloor = true;
let mockSepolia = true;

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({ readContract: mockRead }),
}));
jest.mock("@/lib/stream/instances", () => {
  const actual = jest.requireActual("@/lib/stream/instances");
  return {
    ...actual,
    getStreamInstance: () => ({
      ...actual.getStreamInstance(),
      unclaimedPeriodFloor: mockFloor,
    }),
  };
});
jest.mock("@/components/stream-sepolia/WalletGate", () => ({
  WalletGate: () => <button type="button">Switch to Sepolia</button>,
  useStreamWallet: () => ({ address: mockViewer, onSepolia: mockSepolia }),
}));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({
  useClaimable: () => ({ data: mockAmounts }),
}));
jest.mock("@/components/stream-sepolia/TxAction", () => ({
  TxAction({
    label,
    request,
  }: {
    label: string;
    request: () => StreamTxRequest;
  }) {
    mockRequest(request());
    return <button type="button">{label}</button>;
  },
}));

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RefundBanner />
    </QueryClientProvider>
  );

beforeEach(() => {
  mockAmounts = { english: 0n, edition: 0n, independentEdition: 0n };
  mockRead.mockReset();
  mockRequest.mockClear();
  mockFloor = true;
  mockSepolia = true;
});

it("shows a current date for each auction without claiming the balance has been paid", async () => {
  mockAmounts = {
    english: 50000000000000000n,
    edition: 2n,
    independentEdition: 3n,
  };
  mockRead.mockResolvedValue(1800000000n);
  show();
  await waitFor(() => {
    expect(screen.getAllByText(/2027.*oldest part/)).toHaveLength(3);
  });
  expect(
    screen.getByText(/0.05 ETH available to withdraw/)
  ).toBeInTheDocument();
  expect(screen.queryByText(/paid your wallet/)).not.toBeInTheDocument();
  expect(screen.getByText(/as little as 30 days/)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Withdraw 1/1 credit" })
  ).toBeEnabled();
  expect(
    screen.getByRole("button", { name: "Withdraw edition credit" })
  ).toBeEnabled();
  expect(
    screen.getByRole("button", { name: "Withdraw Independent edition credit" })
  ).toBeEnabled();
  const { addresses } = getStreamInstance();
  for (const address of [
    addresses.englishAuction,
    addresses.editionAuction,
    addresses.independentEditionAuction,
  ]) {
    const english = address === addresses.englishAuction;
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({
        address,
        functionName: english ? "expiresAt" : "creditExpiresAt",
        args: [mockViewer],
      })
    );
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        address,
        functionName: "claim",
        args: english ? [mockViewer] : [CURRENCY_ETH, mockViewer],
      })
    );
  }
});

it("leaves withdrawal available on a failed read and avoids asserting a floor for earlier instances", async () => {
  mockAmounts.edition = 5n;
  mockRead.mockRejectedValue(new Error("unavailable"));
  mockFloor = false;
  show();
  expect(
    await screen.findByText(/Expiration date unavailable/)
  ).toBeInTheDocument();
  expect(screen.queryByText(/30 days/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Withdraw edition credit" })
  ).toBeEnabled();
  expect(mockRead).toHaveBeenCalledTimes(1);
});

it.each([0n, 2n ** 200n])(
  "does not invent a date for an invalid expiry",
  async (value) => {
    mockAmounts.english = 1n;
    mockRead.mockResolvedValue(value);
    show();
    expect(
      await screen.findByText(/Expiration date unavailable/)
    ).toBeInTheDocument();
  }
);

it("makes no date reads without credit or off Sepolia", () => {
  const view = show();
  view.unmount();
  mockAmounts.english = 1n;
  mockSepolia = false;
  show();
  expect(screen.getByRole("button", { name: "Switch to Sepolia" })).toBeEnabled();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockRead).not.toHaveBeenCalled();
});
