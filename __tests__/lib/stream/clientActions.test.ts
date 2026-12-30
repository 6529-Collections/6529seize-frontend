/**
 * @jest-environment node
 */
import { getAbiItem, getAddress, http } from "viem";
import { sepolia } from "viem/chains";

import { englishAuctionAbi } from "@/lib/stream/abis";
import "@/lib/stream/client";
import { getStreamInstance } from "@/lib/stream/instances";
import { startReceipt } from "./fixtures/startReceipt";
import { getStreamClient, getStreamLogClient } from "@/lib/stream/clientSource";

const mockRequest = jest.fn();
jest.mock("client-only", () => ({}));
jest.mock("viem", () => {
  const actual = jest.requireActual<typeof import("viem")>("viem");
  return { ...actual, http: jest.fn(() => actual.custom({ request: mockRequest }, { retryCount: 0 })) };
});

it("reads the network from the existing Stream relay on both browser clients", async () => {
  mockRequest.mockResolvedValueOnce("0xaa36a7").mockResolvedValueOnce("0x1");
  await expect(getStreamClient().getChainId()).resolves.toBe(sepolia.id);
  await expect(getStreamLogClient().getChainId()).resolves.toBe(1);
  expect(http).toHaveBeenCalledWith("/api/stream/rpc", expect.anything());
  expect(mockRequest).toHaveBeenCalledTimes(2);
  for (const [request] of mockRequest.mock.calls) {
    expect(request).toMatchObject({ method: "eth_chainId" });
  }
});

it("reads a single older auction block through the browser action", async () => {
  const { stream, englishAuction } = getStreamInstance().addresses;
  const receipt = startReceipt(stream, [8n]);
  mockRequest.mockResolvedValueOnce(receipt.logs.map((log) => ({
    ...log, blockNumber: "0x13", logIndex: "0x0", transactionIndex: "0x0",
  })));
  const logs = await getStreamClient().getLogs({
    address: englishAuction, event: getAbiItem({ abi: englishAuctionAbi, name: "SaleStarted" }),
    fromBlock: 19n, toBlock: 19n, strict: true,
  });
  expect(mockRequest.mock.calls.at(-1)?.[0]).toMatchObject({
    method: "eth_getLogs", params: [{ address: englishAuction, fromBlock: "0x13", toBlock: "0x13" }],
  });
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({
    eventName: "SaleStarted", args: { token: getAddress(stream), tokenId: 8n }, blockNumber: 19n,
    blockHash: receipt.blockHash, transactionHash: receipt.transactionHash, logIndex: 0,
  });
});

const originalId = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

function laggingReceipt(returnedId: string | undefined) {
  const { stream } = getStreamInstance().addresses;
  const hash = originalId;
  const candidate = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
  const original = { hash: returnedId, from: stream, to: stream, chainId: "0xaa36a7", value: "0x0", input: "0x12", nonce: "0x5" };
  const onReplaced = jest.fn();
  mockRequest.mockImplementation(async ({ method }) => {
    if (method === "eth_blockNumber") return "0x13";
    if (method === "eth_getTransactionByHash") return original;
    if (method === "eth_getTransactionReceipt") return null;
    if (method === "eth_getBlockByNumber") return {
      number: "0x13",
      transactions: [{ ...original, hash: candidate, input: "0x" }],
    };
    throw new Error("Unexpected read");
  });
  return { hash, candidate, stream, onReplaced } as const;
}

it("preserves viem's same-nonce candidate when its receipt lags behind its block", async () => {
  const { hash, candidate, stream, onReplaced } = laggingReceipt(originalId);
  await expect(getStreamClient().waitForTransactionReceipt({ hash, onReplaced, timeout: 3_000 })).rejects.toMatchObject({
    original: { hash, from: stream, nonce: 5 },
    candidate,
  });
  expect(onReplaced).not.toHaveBeenCalled();
  expect(mockRequest.mock.calls.at(-1)?.[0]).toMatchObject({
    method: "eth_getTransactionReceipt", params: [candidate],
  });
});

it.each([
  undefined,
  "0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
  "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
])(
  "keeps the original pending if the RPC returns a missing or mismatched transaction id %#",
  async (returnedId) => {
    const { hash, candidate, onReplaced } = laggingReceipt(returnedId);
    await expect(
      getStreamClient().waitForTransactionReceipt({ hash, onReplaced, timeout: 3_000 })
    ).rejects.toMatchObject({ name: "TransactionReceiptNotFoundError" });
    expect(onReplaced).not.toHaveBeenCalled();
    expect(mockRequest.mock.calls.at(-1)?.[0]).toMatchObject({
      method: "eth_getTransactionReceipt", params: [candidate],
    });
  }
);
