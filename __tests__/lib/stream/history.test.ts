/**
 * @jest-environment node
 */
import { BaseError, encodeFunctionData, getAbiItem, multicall3Abi, numberToHex, parseAbiItem, toEventSelector, TransactionNotFoundError, type Hex } from "viem";

import { getStreamInstance } from "@/lib/stream/instances";
import { historyUnavailableSeen, HistoryUnavailableError, isPrunedHistory, unlessHistory } from "@/lib/stream/history";
import { readStartItem, scanLogs } from "@/lib/stream/reads";
import { contentStoreAbi, saleStarterAbi } from "@/lib/stream/abis";
import { buildItem, encodeStreamMint, itemHashOf, mediaListOf, oneItemPackageRoot } from "@/lib/stream/item";
import { startBlock as r13StartBlock } from "@/lib/stream/generated/r13/addresses";

const mockGetBlockNumber = jest.fn();
const mockGetLogs = jest.fn();
const mockClient = {
  getBlockNumber: mockGetBlockNumber,
  getLogs: mockGetLogs,
  getTransaction: jest.fn(),
  readContract: jest.fn(),
  /**
   * The JSON-RPC boundary the SDK's log scan reads through (viem's actions call
   * `request`): the chain ID, then the head and the logs from the mocks above.
   */
  request: jest.fn(async ({ method, params }: { method: string; params?: readonly unknown[] }): Promise<unknown> => {
    if (method === "eth_chainId") return numberToHex(11_155_111);
    if (method === "eth_blockNumber") return numberToHex((await mockGetBlockNumber()) as bigint);
    if (method === "eth_getLogs") return mockGetLogs(params?.[0]);
    throw new Error(`unexpected request ${method}`);
  }),
};
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

/** What a pruned node answers (EIP-4444), as viem wraps it. */
function pruned(): BaseError {
  return new BaseError("RPC Request failed.", { cause: Object.assign(new Error("pruned history unavailable"), { code: 4444 }) });
}

const MANIFEST = getAbiItem({ abi: contentStoreAbi, name: "ManifestRegistered" });
let address = 0;
/** A fresh contract address per test: the log cache is per address. */
function nextAddress(): `0x${string}` {
  address += 1;
  return `0x${address.toString(16).padStart(40, "0")}`;
}

beforeEach(() => {
  mockClient.getBlockNumber.mockReset();
  mockClient.getLogs.mockReset();
  mockClient.getTransaction.mockReset();
  mockClient.readContract.mockReset();
  // A head 127 blocks past the r13 start block, so one 45,000-block scan window covers the range.
  mockClient.getBlockNumber.mockResolvedValue(r13StartBlock + 127n);
});

describe("isPrunedHistory", () => {
  it("recognises code 4444 anywhere in the cause chain, and the provider's wording", () => {
    expect(isPrunedHistory(pruned())).toBe(true);
    expect(isPrunedHistory(new BaseError("x", { details: "pruned history unavailable" }))).toBe(true);
    expect(isPrunedHistory(new BaseError("rate limited"))).toBe(false);
    expect(isPrunedHistory(new Error("pruned history unavailable"))).toBe(false);
  });
});

describe("log scans on a provider that prunes history", () => {
  it("asks again when only some nodes have pruned, and returns the logs", async () => {
    mockClient.getLogs.mockRejectedValueOnce(pruned()).mockRejectedValueOnce(pruned()).mockResolvedValue([]);
    await expect(scanLogs({ address: nextAddress(), event: MANIFEST })).resolves.toEqual([]);
    expect(mockClient.getLogs).toHaveBeenCalledTimes(3);
  });

  it("throws HistoryUnavailableError (never an empty list) when the provider keeps refusing, and the page notice turns on", async () => {
    mockClient.getLogs.mockRejectedValue(pruned());
    const scan = scanLogs({ address: nextAddress(), event: MANIFEST });
    await expect(scan).rejects.toBeInstanceOf(HistoryUnavailableError);
    await expect(scan).rejects.toMatchObject({ code: "HISTORY_UNAVAILABLE", errorName: "historyUnavailable" });
    expect(historyUnavailableSeen()).toBe(true);
  });

  it("passes other errors on as they are", async () => {
    mockClient.getLogs.mockRejectedValue(new BaseError("rate limited"));
    await expect(scanLogs({ address: nextAddress(), event: MANIFEST })).rejects.toThrow("rate limited");
  });
});

const SEEN = parseAbiItem("event Seen(uint256 indexed id)");

function seenLog(contract: Hex, block: bigint, id: number) {
  return {
    address: contract,
    blockNumber: numberToHex(block),
    data: "0x",
    topics: [toEventSelector(SEEN), numberToHex(id, { size: 32 })],
  };
}

describe("wide log scans on public Sepolia providers", () => {
  const start = getStreamInstance().sdk.startBlock;

  beforeEach(() => {
    mockGetBlockNumber.mockResolvedValue(start + 2_802n);
  });

  it("reads every block once on smaller pages after a wide request fails", async () => {
    const contract = nextAddress();
    mockGetLogs
      .mockRejectedValueOnce(new BaseError("Invalid params", { details: "Block range too large" }))
      .mockResolvedValueOnce([seenLog(contract, start + 1_399n, 1)])
      .mockResolvedValueOnce([seenLog(contract, start + 1_400n, 2)])
      .mockResolvedValueOnce([seenLog(contract, start + 2_800n, 3)]);

    const logs = await scanLogs({ address: contract, event: SEEN });

    expect(logs.map((log) => log.args.id)).toEqual([1n, 2n, 3n]);
    expect(mockGetLogs.mock.calls).toEqual(
      ([[0n, 2_800n], [0n, 1_399n], [1_400n, 2_799n], [2_800n, 2_800n]] as const).map(([from, to]) => [
        expect.objectContaining({ fromBlock: numberToHex(start + from), toBlock: numberToHex(start + to) }),
      ])
    );
  });

  it("can recover when the fallback node has pruned the wide range", async () => {
    const contract = nextAddress();
    mockGetLogs.mockRejectedValueOnce(new HistoryUnavailableError(start, start + 2_800n)).mockResolvedValue([]);
    await expect(scanLogs({ address: contract, event: SEEN })).resolves.toEqual([]);
    expect(mockGetLogs).toHaveBeenCalledTimes(4);
  });

  it("does not split a request for exactly 1,400 blocks", async () => {
    mockGetBlockNumber.mockResolvedValue(start + 1_401n);
    mockGetLogs.mockRejectedValue(new Error("Block range too large"));
    await expect(scanLogs({ address: nextAddress(), event: SEEN })).rejects.toThrow("Block range too large");
    expect(mockGetLogs).toHaveBeenCalledTimes(1);
  });

  it("does not split a wide request on a rate limit alone", async () => {
    mockGetLogs.mockRejectedValue(new Error("rate limited"));
    await expect(scanLogs({ address: nextAddress(), event: SEEN })).rejects.toThrow("rate limited");
    expect(mockGetLogs).toHaveBeenCalledTimes(1);
  });

  it("retries only the throttled page and keeps the earlier logs", async () => {
    const contract = nextAddress();
    mockGetLogs
      .mockRejectedValueOnce(new Error("Block range too large"))
      .mockResolvedValueOnce([seenLog(contract, start, 1)])
      .mockRejectedValueOnce(new Error("Too many requests"))
      .mockResolvedValueOnce([seenLog(contract, start + 1_400n, 2)])
      .mockResolvedValueOnce([]);
    const logs = await scanLogs({ address: contract, event: SEEN });
    expect(logs.map((log) => log.args.id)).toEqual([1n, 2n]);
    expect(mockGetLogs).toHaveBeenCalledTimes(5);
    expect(mockGetLogs.mock.calls[3]).toEqual(mockGetLogs.mock.calls[2]);
  });

  it("discards partial reads and starts from the first block again after a failed page", async () => {
    const contract = nextAddress();
    mockGetLogs
      .mockRejectedValueOnce(new Error("Block range too large"))
      .mockResolvedValueOnce([seenLog(contract, start, 1)])
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockRejectedValueOnce(new Error("rate limited"))
      .mockResolvedValueOnce([seenLog(contract, start, 2)]);
    await expect(scanLogs({ address: contract, event: SEEN })).rejects.toThrow("rate limited");
    expect(mockGetLogs).toHaveBeenCalledTimes(4);
    const logs = await scanLogs({ address: contract, event: SEEN });
    expect(logs.map((log) => log.args.id)).toEqual([2n]);
    expect(mockGetLogs).toHaveBeenLastCalledWith(expect.objectContaining({ fromBlock: numberToHex(start) }));
  });
});

describe("readStartItem verifies the token's item before returning any start", () => {
  const hash = numberToHex(91, { size: 32 });
  const work = { token: nextAddress(), tokenId: 3n };
  const auction = nextAddress();
  const draft = {
    artist: nextAddress(),
    collectionId: 2n,
    contentHash: numberToHex(1, { size: 32 }),
    primaryFileId: numberToHex(2, { size: 32 }),
    recordFileId: numberToHex(3, { size: 32 }),
    cc0TextFileId: numberToHex(4, { size: 32 }),
  };
  const media = mediaListOf(draft);
  const item = buildItem(draft);
  const stored = itemHashOf(item);
  const other = buildItem({ ...draft, collectionId: 4n });

  function start(value = item, files = media) {
    const request = encodeStreamMint({
      packageRoot: oneItemPackageRoot(itemHashOf(value)),
      item: value,
      proof: [],
      nonce: 1n,
      deadline: 1_900_000_000n,
      signature: `0x${"ab".repeat(85)}`,
    });
    return encodeFunctionData({ abi: saleStarterAbi, functionName: "start", args: [auction, work.token, request, files] });
  }

  function batch(...calls: Hex[]) {
    return encodeFunctionData({
      abi: multicall3Abi,
      functionName: "aggregate3",
      args: [calls.map((callData) => ({ target: getStreamInstance().addresses.saleStarter, allowFailure: false, callData }))],
    });
  }

  it("checks a single start against the requested token and ID", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: start() });
    mockClient.readContract.mockResolvedValue(stored);
    await expect(readStartItem(hash, true, work)).resolves.toMatchObject({ item, media });
    expect(mockClient.readContract).toHaveBeenCalledWith(expect.objectContaining({
      address: work.token, functionName: "itemHashOf", args: [work.tokenId],
    }));
  });

  it("rejects a lone nonmatching start, including inside a batch", async () => {
    mockClient.getTransaction.mockResolvedValueOnce({ input: start(other) }).mockResolvedValueOnce({ input: batch(start(other)) });
    mockClient.readContract.mockResolvedValue(stored);
    await expect(readStartItem(hash, true, work)).resolves.toBeNull();
    await expect(readStartItem(hash, true, work)).resolves.toBeNull();
  });

  it("does not read a token for unrecognized calldata", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: "0x" });
    await expect(readStartItem(hash, true, work)).resolves.toBeNull();
    expect(mockClient.readContract).not.toHaveBeenCalled();
  });

  it("selects the matching item and media in a package with one token read", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: batch(start(other), start()) });
    mockClient.readContract.mockResolvedValue(stored);
    await expect(readStartItem(hash, true, work)).resolves.toMatchObject({ item, media });
    expect(mockClient.readContract).toHaveBeenCalledTimes(1);
  });

  it("rejects a media list that differs from the matching item's commitment", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: start(item, mediaListOf({ ...draft, primaryFileId: hash })) });
    mockClient.readContract.mockResolvedValue(stored);
    await expect(readStartItem(hash, true, work)).resolves.toBeNull();
  });

  it("propagates a rejected token read without falling back to calldata", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: start() });
    const failure = new Error("provider unavailable");
    mockClient.readContract.mockRejectedValue(failure);
    await expect(readStartItem(hash, true, work)).rejects.toBe(failure);
    expect(mockClient.readContract).toHaveBeenCalledTimes(1);
  });

  it("preserves the history notice when item verification needs pruned data", async () => {
    mockClient.getTransaction.mockResolvedValue({ input: start() });
    mockClient.readContract.mockRejectedValue(pruned());
    await expect(readStartItem(hash, true, work)).rejects.toBeInstanceOf(HistoryUnavailableError);
    expect(mockClient.readContract).toHaveBeenCalledTimes(4);
  });
});

describe("readStartItem on a provider that prunes history", () => {
  it("treats a start transaction the provider cannot find as pruned history, not as no item", async () => {
    mockClient.getTransaction.mockRejectedValue(new TransactionNotFoundError({ hash: `0x${"ab".repeat(32)}` as Hex }));
    await expect(readStartItem(`0x${"ab".repeat(32)}`, true, { token: nextAddress(), tokenId: 1n })).rejects.toBeInstanceOf(HistoryUnavailableError);
    expect(mockClient.getTransaction).toHaveBeenCalledTimes(4);
  });
});

describe("unlessHistory", () => {
  it("passes a history failure on, and turns any other failure into the fallback", async () => {
    await expect(Promise.reject(new HistoryUnavailableError(1n, 2n)).catch(unlessHistory([]))).rejects.toBeInstanceOf(HistoryUnavailableError);
    await expect(Promise.reject(new Error("other")).catch(unlessHistory([]))).resolves.toEqual([]);
  });
});
