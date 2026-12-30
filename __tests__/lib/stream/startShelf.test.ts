/**
 * @jest-environment node
 */
import { isContractRevert } from "@6529-collections/stream-sdk";

import type { PendingStart } from "@/lib/stream/startFile";
import { publishStartedWork, recoverStart } from "@/lib/stream/startShelf";

const mockRead = jest.fn();
const mockCheck = jest.fn();
const mockChain = jest.fn();
const mockBlock = jest.fn();
const mockReceipt = jest.fn();
const mockTransaction = jest.fn();
const mockHash = jest.fn();
jest.mock("@/lib/stream/item", () => ({ itemHashOf: () => mockHash(), mediaMatchesItem: () => true }));
jest.mock("@/lib/stream/clientSource", () => ({
  STREAM_CHAIN: { id: 11155111 },
  getStreamClient: () => ({
    readContract: mockRead, simulateContract: mockCheck, getChainId: mockChain,
    getTransactionReceipt: mockReceipt, getTransaction: mockTransaction, getBlock: mockBlock,
  }),
}));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ addresses: { contentStore: "0xc", workFacts: "0xf" } }),
}));
jest.mock("@/lib/stream/abis", () => ({ contentStoreAbi: [], streamAbi: [], workFactsAbi: [] }));
jest.mock("@/lib/stream/create", () => ({}));
jest.mock("@/lib/stream/startFile", () => ({ startCallOf: () => ({ address: "0x3" }) }));
jest.mock("@/lib/stream/streamTx", () => ({ streamTx: (input: unknown) => input }));
jest.mock("@6529-collections/stream-sdk", () => ({ ...jest.requireActual("@6529-collections/stream-sdk"), isContractRevert: jest.fn() }));

const work = { token: "0x10", itemHash: "0xabc", item: { contentHash: "0xab" }, media: [{ fileId: "0x2" }] } as unknown as PendingStart;
const io = { account: "0x33" as const, send: jest.fn() };
const opened = { opened: true, onChainComplete: false };

beforeEach(() => {
  io.send.mockReset();
  mockRead.mockReset().mockResolvedValueOnce("0xABC").mockResolvedValueOnce(opened);
  mockCheck.mockReset();
  jest.mocked(isContractRevert).mockReturnValue(false);
});

describe("uncertain start recovery", () => {
  const lost = { account: "0x1", target: "0x3", hash: "0x4" } as const;
  const block = { number: 11n, hash: `0x${"99".repeat(32)}` };
  beforeEach(() => {
    mockChain.mockReset().mockResolvedValue(11155111);
    mockBlock.mockReset().mockResolvedValue(block);
    mockHash.mockReset().mockReturnValue(work.itemHash);
    mockRead.mockReset().mockResolvedValueOnce(8n).mockResolvedValueOnce("0xABC");
    mockReceipt.mockReset();
    mockTransaction.mockReset();
  });

  it("only recovers the matching token and item at a stable block", async () => {
    await expect(recoverStart(work, lost)).resolves.toBe(8n);
    expect(mockRead).toHaveBeenNthCalledWith(1, expect.objectContaining({
      functionName: "tokenOfContent", address: work.token, blockNumber: 11n, args: ["0xab"],
    }));
    expect(mockRead).toHaveBeenNthCalledWith(2, expect.objectContaining({
      functionName: "itemHashOf", address: work.token, blockNumber: 11n, args: [8n],
    }));
  });

  it("refuses different networks, targets and metadata before the lookup", async () => {
    mockChain.mockResolvedValueOnce(1);
    await expect(recoverStart(work, lost)).resolves.toBeNull();
    await expect(recoverStart(work, { ...lost, target: "0x5" })).resolves.toBeNull();
    mockHash.mockReturnValue("0xdef");
    await expect(recoverStart(work, lost)).resolves.toBeNull();
    expect(mockRead).not.toHaveBeenCalled();
  });

  it("leaves a displaced block or a different item unresolved", async () => {
    mockBlock.mockResolvedValueOnce(block).mockResolvedValueOnce({ ...block, hash: "0x8" });
    await expect(recoverStart(work, lost)).resolves.toBeNull();
    mockRead.mockResolvedValueOnce(9n).mockResolvedValueOnce("0xdef");
    await expect(recoverStart(work, lost)).resolves.toBeNull();
  });

  it.each([
    { number: 10n, hash: "0x8" },
    { number: 11n, hash: `0x${"77".repeat(32)}` },
    null,
    new Error("old block unavailable"),
  ])("does not clear an uncertain start on an unverified reverted pair %#", async (answer) => {
    const mined = { blockHash: `0x${"77".repeat(32)}`, blockNumber: 10n };
    mockRead.mockReset().mockResolvedValue(0n);
    mockReceipt.mockResolvedValue({ ...mined, transactionHash: lost.hash, status: "reverted" });
    mockTransaction.mockResolvedValue({ ...mined, hash: lost.hash, chainId: 11155111, from: lost.account, to: lost.target });
    mockBlock.mockResolvedValueOnce(block);
    if (answer instanceof Error) mockBlock.mockRejectedValueOnce(answer);
    else mockBlock.mockResolvedValueOnce(answer);
    await expect(recoverStart(work, lost)).resolves.toBeNull();
    expect(mockBlock).toHaveBeenLastCalledWith({ blockNumber: 10n });
    expect(io.send).not.toHaveBeenCalled();
  });

  it("requires matching sender, destination and confirmed block before clearing a reverted transaction", async () => {
    mockRead.mockReset().mockResolvedValue(0n);
    const mined = { blockHash: block.hash, blockNumber: block.number };
    const tx = { ...mined, hash: lost.hash, chainId: 11155111, from: lost.account, to: lost.target };
    mockReceipt.mockResolvedValue({ ...mined, transactionHash: lost.hash, status: "reverted" });
    for (const change of [{ from: "0x2" }, { to: "0x6" }, { blockHash: "0xf" }, { blockNumber: 12n }]) {
      mockTransaction.mockResolvedValueOnce({ ...tx, ...change });
      await expect(recoverStart(work, lost)).resolves.toBeNull();
    }
    mockTransaction.mockResolvedValueOnce(tx);
    await expect(recoverStart(work, lost)).resolves.toBe("reverted");
  });
});

it("refuses to publish after a different item takes the token ID", async () => {
  mockRead.mockReset().mockResolvedValue("0xdef");
  await expect(publishStartedWork(work, 9n, io)).rejects.toThrow();
  expect(mockCheck).not.toHaveBeenCalled();
  expect(io.send).not.toHaveBeenCalled();
});

it("surfaces a lost simulation response for retry", async () => {
  const lost = new Error("outage");
  mockCheck.mockRejectedValue(lost);
  await expect(publishStartedWork(work, 9n, io)).rejects.toBe(lost);
  expect(io.send).not.toHaveBeenCalled();
});

it("does not suppress a contract refusal for complete media", async () => {
  const refusal = new Error("refused");
  jest.mocked(isContractRevert).mockReturnValue(true);
  mockCheck.mockRejectedValue(refusal);
  mockRead.mockResolvedValueOnce(opened).mockResolvedValueOnce(true);
  await expect(publishStartedWork(work, 9n, io)).rejects.toBe(refusal);
  expect(io.send).not.toHaveBeenCalled();
});

it("skips the mark only after confirming the record and incomplete media", async () => {
  jest.mocked(isContractRevert).mockReturnValue(true);
  mockCheck.mockRejectedValue(new Error("refused"));
  mockRead.mockResolvedValueOnce(opened).mockResolvedValueOnce(false);
  await expect(publishStartedWork(work, 9n, io)).resolves.toBe(false);
  expect(mockRead).toHaveBeenLastCalledWith(expect.objectContaining({ functionName: "isComplete", args: ["0x2"] }));
  expect(io.send).not.toHaveBeenCalled();
});
