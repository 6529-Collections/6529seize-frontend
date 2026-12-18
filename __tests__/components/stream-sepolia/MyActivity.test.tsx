import { render, screen, within } from "@testing-library/react";

import { MyActivity } from "@/components/stream-sepolia/MyActivity";
import { readMyActivity } from "@/lib/stream/activity";
import { AUCTION_STATE } from "@/lib/stream/state";

const viewer = "0x7777777777777777777777777777777777777777";
const token = "0x1111111111111111111111111111111111111111";
const eth = 10n ** 18n;
const endTime = 8_000n;
const mockRead = jest.fn();
const mockSales = jest.fn();
const mockBids = jest.fn();
let mockActivity: Awaited<ReturnType<typeof readMyActivity>>;

jest.mock("@/hooks/useBrowserLocale", () => ({ useBrowserLocale: () => "en-US" }));
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({ readContract: mockRead }),
  getStreamLogClient: () => ({}),
}));
jest.mock("@/lib/stream/client", () => ({}));
jest.mock("@/lib/stream/accounts", () => ({ artistIdFor: async () => 1n }));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ name: "test", addresses: { englishAuction: "english" } }),
}));
jest.mock("@/lib/stream/reads", () => ({
  listSalesWithStarts: () => mockSales(),
  ONE_BID_PLACED: "bid",
  scanLogs: async ({ event }: { event: unknown }) => event === "bid" ? mockBids() : [],
}));
jest.mock("@/lib/stream/item", () => ({}));
jest.mock("@/lib/stream/money", () => ({}));
jest.mock("@/lib/stream/release", () => ({}));
jest.mock("@/lib/stream/refundRoute", () => ({ refundRoute: () => ({ kind: "credit" }) }));
jest.mock("@/lib/stream/startFile", () => ({}));
jest.mock("@/lib/stream/streamTx", () => ({}));
jest.mock("@/components/stream-sepolia/AccountPanel", () => ({ AccountPanel: () => null }));
jest.mock("@/components/stream-sepolia/PendingPackages", () => ({ PendingPackages: () => null, ConsentRequests: () => null }));
jest.mock("@/components/stream-sepolia/WorkMoney", () => ({}));
jest.mock("@/components/stream-sepolia/StreamNav", () => ({ workHref: () => "/stream" }));
jest.mock("@/components/stream-sepolia/WorkTitle", () => ({ WorkTitle: () => "Work" }));
jest.mock("@/components/stream-sepolia/WalletGate", () => ({ useStreamWallet: () => ({ address: viewer }) }));
jest.mock("@/components/stream-sepolia/TxAction", () => ({}));
jest.mock("@/components/stream-sepolia/StreamLoading", () => ({}));
jest.mock("@/components/stream-sepolia/OneOfOnePanel", () => ({}));
jest.mock("@/components/stream-sepolia/useStreamData", () => ({ useNow: () => 1000, usePendingStarts: () => ({}) }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[1] === "activity") return { data: mockActivity };
    if (queryKey[1] === "escrow") return { data: { owed: 7n * eth } };
    if (queryKey[1] === "edition-claim") return { data: {} };
    return {};
  },
}));

const position = (logIndex: number) => ({ logIndex, blockNumber: 10n, blockHash: "0xab" });
const start = (saleId: bigint, index: number) => ({ ...position(index), args: { saleId, startTime: BigInt(index) } });
const bid = (saleId: bigint, index: number, amount: bigint) => ({ ...position(index), args: { saleId, amount } });
const sale = { saleId: 1n, token, tokenId: 2n, curated: false, bidder: viewer, bid: eth, state: AUCTION_STATE.SETTLED, endTime };
const first = start(1n, 1);
const restart = start(1n, 3);
const prior = bid(1n, 2, 9n * eth);
const newBid = bid(1n, 4, eth);

beforeEach(() => {
  mockRead.mockReset().mockImplementation(async ({ functionName }: { functionName: string }) => {
    if (functionName === "auctionClock") return [sale.state, endTime, 0n, 3n];
    if (functionName === "claimable") return 0n;
    throw new Error(functionName);
  });
  mockBids.mockReturnValue([prior, newBid]);
  mockSales.mockReturnValue({ sales: [sale], starts: [first, restart] });
});

it("keeps the returned bid in history after credit withdrawal or expiry and shows only the actual win", async () => {
  mockActivity = {
    ...(await readMyActivity(viewer)),
    editionBids: [{
      master: token, tokenId: 2n, auction: token, saleId: 5n, bidId: 6n, quantity: 1,
      priceEach: 3n * eth, unitsWon: 0n, refund: 3n * eth, final: true, claimed: true, claimHash: "0xaa",
    }],
  };
  render(<MyActivity />);
  const rows = within(screen.getByRole("region", { name: "Your 1/1 bids" })).getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent("Your bid: 1 ETH · Won");
  expect(rows[1]).toHaveTextContent("Your bid: 9 ETH · Earlier auction (round 1)");
  expect(rows[1]).toHaveTextContent("This bid came back to you as a credit.");
  expect(rows[1]).not.toHaveTextContent(/Won|Outbid|Top bid/);
  expect(rows[2]).toHaveTextContent("No 1/1 credit waiting for this wallet.");
  expect(screen.getByRole("region", { name: "Your edition bids" })).toHaveTextContent("The auction credited 3 ETH");
  expect(screen.getByRole("region", { name: "Held for you in escrow" })).toHaveTextContent("7 ETH");
});

it("keeps current credit separate and visible during a reorg", async () => {
  mockBids.mockReturnValue([{ ...prior, blockHash: "0xff" }, newBid]);
  mockRead.mockImplementation(async ({ functionName }: { functionName: string }) =>
    functionName === "claimable" ? 2n * eth : [sale.state, endTime, 0n, 3n]
  );
  mockActivity = await readMyActivity(viewer);
  render(<MyActivity />);
  expect(screen.getByText(/bid history is still catching up/)).toBeInTheDocument();
  expect(screen.getByText(/2 ETH available from your 1\/1 bids/)).toBeInTheDocument();
  expect(screen.queryByText(/Your bid:/)).not.toBeInTheDocument();
});

it("does not check the clock of curated sales or sales with no bids from this wallet", async () => {
  mockSales.mockReturnValue({ sales: [{ ...sale, curated: true }, { ...sale, saleId: 2n }], starts: [first, start(2n, 1)] });
  mockBids.mockReturnValue([newBid]);
  const result = await readMyActivity(viewer);
  expect(result.oneOfOneBids).toEqual([expect.objectContaining({ highest: eth, leading: true, previousRound: null })]);
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(mockRead).toHaveBeenCalledWith(expect.objectContaining({ functionName: "claimable", args: [viewer] }));
});

it("does not infer the current round from a missing start or stale leading bid", async () => {
  mockSales.mockReturnValueOnce({ sales: [sale], starts: [first] });
  expect(await readMyActivity(viewer)).toMatchObject({ historyPending: true, oneOfOneBids: [] });
  mockBids.mockReturnValue([prior]);
  expect(await readMyActivity(viewer)).toMatchObject({ historyPending: true, oneOfOneBids: [] });
});

it("bounds clock reads even when the viewer bid on many different auctions", async () => {
  const ids = Array.from({ length: 10 }, (_, i) => BigInt(i + 1));
  mockSales.mockReturnValue({
    sales: ids.map((saleId) => ({ ...sale, saleId })),
    starts: ids.map((saleId) => start(saleId, 1)),
  });
  mockBids.mockReturnValue(ids.map((saleId) => bid(saleId, 2, eth)));
  let active = 0;
  let peak = 0;
  mockRead.mockImplementation(async ({ functionName }: { functionName: string }) => {
    if (functionName === "claimable") return 0n;
    active++;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active--;
    return [sale.state, endTime, 0n, 0n];
  });
  expect((await readMyActivity(viewer)).oneOfOneBids).toHaveLength(10);
  expect(peak).toBeLessThanOrEqual(4);
  expect(mockRead).toHaveBeenCalledTimes(11);
});
