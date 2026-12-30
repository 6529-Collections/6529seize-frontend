/** @jest-environment node */
import { readMyActivity } from "@/lib/stream/activity";
import { AUCTION_STATE } from "@/lib/stream/state";

const viewer = "0x7777777777777777777777777777777777777777";
const other = "0x3333333333333333333333333333333333333333";
const token = "0x1111111111111111111111111111111111111111";
const mockRead = jest.fn();
const mockSales = jest.fn();
const mockBids = jest.fn();

jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({ readContract: mockRead }),
  getStreamLogClient: () => ({}),
}));
jest.mock("@/lib/stream/accounts", () => ({ artistIdFor: async () => 1n }));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ name: "test", addresses: { englishAuction: "english" } }),
}));
jest.mock("@/lib/stream/reads", () => ({
  listSalesWithStarts: () => mockSales(),
  ONE_BID_PLACED: "bid",
  scanLogs: async ({ event, args }: { event: unknown; args?: { bidder?: string } }) =>
    event === "bid" ? mockBids(args?.bidder) : [],
}));

const position = (logIndex: number) => ({ logIndex, blockNumber: 10n, blockHash: "0xab" });
const start = (index: number) => ({ ...position(index), args: { saleId: 1n, startTime: BigInt(index) } });
const bid = (index: number, amount: bigint) => ({ ...position(index), args: { saleId: 1n, amount } });
const sale = {
  saleId: 1n, token, tokenId: 2n, curated: false, bidder: viewer, bid: 1n,
  state: AUCTION_STATE.SETTLED, endTime: 8000n,
};

beforeEach(() => {
  mockSales.mockReset().mockReturnValue({ sales: [sale], starts: [start(1), start(3)] });
  mockBids.mockReset().mockReturnValue([]);
  mockRead.mockReset().mockImplementation(async ({ functionName }: { functionName: string }) => {
    if (functionName === "auctionClock") return [sale.state, sale.endTime, 0n, 3n];
    if (functionName === "claimable") return 0n;
    throw new Error(functionName);
  });
});

it("keeps a missing winner history pending until the viewer's actual bid and prior rounds arrive", async () => {
  expect(await readMyActivity(viewer)).toMatchObject({ historyPending: true, oneOfOneBids: [], oneOfOneCredit: 0n });
  expect(mockRead).toHaveBeenCalledTimes(1);
  expect(mockRead).toHaveBeenCalledWith(expect.objectContaining({ functionName: "claimable", args: [viewer] }));
  mockBids.mockReturnValue([bid(2, 9n), bid(4, 1n)]);
  expect(await readMyActivity(viewer)).toMatchObject({
    historyPending: false,
    oneOfOneCredit: 0n,
    oneOfOneBids: [{ previousRound: null, highest: 1n, leading: true }, { previousRound: 1, highest: 9n }],
  });
});

it("does not carry pending history to another wallet or turn an expired credit into a bid", async () => {
  expect((await readMyActivity(viewer)).historyPending).toBe(true);
  expect(await readMyActivity(other)).toMatchObject({ historyPending: false, oneOfOneBids: [], oneOfOneCredit: 0n });
  expect(mockBids).toHaveBeenLastCalledWith(other);
  mockSales.mockReturnValue({ sales: [{ ...sale, bidder: other }], starts: [start(1), start(3)] });
  mockBids.mockReturnValue([bid(2, 9n)]);
  expect(await readMyActivity(viewer)).toMatchObject({
    historyPending: false, oneOfOneBids: [{ previousRound: 1, highest: 9n }], oneOfOneCredit: 0n,
  });
});

it("leaves unrelated sales and the curated path alone without any auction clock reads", async () => {
  mockSales.mockReturnValue({ sales: [{ ...sale, curated: true }, { ...sale, saleId: 2n, bidder: other }], starts: [] });
  expect(await readMyActivity(viewer)).toMatchObject({ historyPending: false, oneOfOneBids: [] });
  expect(mockRead).toHaveBeenCalledTimes(1);
});
