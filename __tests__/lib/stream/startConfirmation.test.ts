/**
 * @jest-environment node
 */
import { encodeFunctionData, parseAbi, zeroAddress, zeroHash, type TransactionReceipt } from "viem";

import { toStoredFile } from "@/lib/stream/content";
import { mintedTokenFromItem } from "@/lib/stream/contentRelease";
import { fileIdOf } from "@/lib/stream/create";
import { keepReplacement } from "@/lib/stream/creationStatus";
import { startCuratedSale, type CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { getStreamInstance } from "@/lib/stream/instances";
import { buildItem, itemHashOf, mediaListOf, oneItemPackageRoot } from "@/lib/stream/item";
import { confirmStart, startSender } from "@/lib/stream/startConfirmation";
import type { StreamTxRequest } from "@/lib/stream/streamTx";
import { blockHash, startReceipt, transactionHash } from "./fixtures/startReceipt";

const mockClient = { getChainId: jest.fn(), getTransaction: jest.fn(), getTransactionReceipt: jest.fn(), getBlock: jest.fn(), getBlockNumber: jest.fn(), getLogs: jest.fn() };
jest.mock("@/lib/stream/contentRelease", () => ({ mintedTokenFromItem: jest.fn() }));
jest.mock("@/lib/stream/clientSource", () => ({ getStreamClient: () => mockClient, STREAM_CHAIN: { id: 11_155_111 } }));

const token = getStreamInstance().addresses.stream;
const first = "0x11";
const second = "0x22";
const tx = { hash: transactionHash, blockHash, blockNumber: 19n, chainId: 11_155_111 };

beforeEach(() => {
  mockClient.getBlock.mockReset().mockResolvedValue({ number: 19n, hash: blockHash });
  mockClient.getTransactionReceipt.mockReset();
  mockClient.getBlockNumber.mockReset();
  mockClient.getLogs.mockReset();
  mockClient.getChainId.mockReset().mockResolvedValue(11_155_111);
  mockClient.getTransaction.mockReset().mockResolvedValue(tx);
});

async function draftWork() {
  const { saleStarter } = getStreamInstance().addresses;
  const media = await toStoredFile(new Uint8Array([1, 2, 3]), "image/png");
  const record = await toStoredFile(new Uint8Array([4, 5]), "application/json");
  const draft = {
    artist: token, artistId: 3n, collectionId: 2n, contentHash: media.sha256,
    primaryFileId: fileIdOf(media), recordFileId: fileIdOf(record), cc0TextFileId: zeroHash,
  } as const;
  const item = buildItem(draft);
  const itemHash = itemHashOf(item);
  const context: CuratedWorkContext = {
    artist: token, artistId: draft.artistId, media, record, collectionId: draft.collectionId, editionCap: null,
    item, itemHash, mediaList: mediaListOf(draft), packageRoot: oneItemPackageRoot(itemHash),
  };
  const request = { abi: parseAbi(["function start()"]), functionName: "start", address: saleStarter } as const;
  return { saleStarter, context, itemHash, request };
}

it("does not request a second signature when a recorded receipt is followed by a zero mint", async () => {
  const { context, itemHash, request } = await draftWork();
  const io = { account: token, send: jest.fn().mockResolvedValue(startReceipt(token, [8n])), signTypedData: jest.fn() };
  const send = startSender(io, token, [{ context, itemHash, callId: "start:0" }]);
  await send(request, ["start:0"]);
  mockClient.getTransaction.mockRejectedValueOnce(new Error("lagging RPC"));
  await expect(confirmStart(context, token, itemHash, 8n)).rejects.toMatchObject({ errorName: "pendingStart" });
  jest.mocked(mintedTokenFromItem).mockResolvedValueOnce(0n).mockResolvedValueOnce(8n);
  await expect(startCuratedSale(context, io)).rejects.toMatchObject({ errorName: "pendingStart" });
  expect(context.tokenId).toBeUndefined();
  await expect(startCuratedSale(context, io)).resolves.toBe(false);
  expect(context.tokenId).toBe(8n);
  expect(io.send).toHaveBeenCalledTimes(1);
  expect(io.signTypedData).not.toHaveBeenCalled();
});

it("holds a single uncertain start until the exact call, auction receipt and block agree with the minted item", async () => {
  const { saleStarter, context, itemHash, request } = await draftWork();
  const unknown = Object.assign(new Error("unknown"), { errorName: "creationUnknown", hash: transactionHash });
  const io = { account: token, send: jest.fn().mockRejectedValue(unknown), signTypedData: jest.fn() };
  const send = startSender(io, token, [{ context, itemHash, callId: "start:0" }]);
  await expect(send(request, ["start:0"])).rejects.toBe(unknown);
  jest.mocked(mintedTokenFromItem).mockResolvedValue(8n);
  const submitted = { ...tx, input: encodeFunctionData(request), from: token, to: saleStarter, value: 0n };
  mockClient.getTransaction.mockResolvedValue(submitted);
  const receipt = { ...startReceipt(token, [8n]), from: token, to: saleStarter };
  mockClient.getTransactionReceipt.mockResolvedValue(receipt).mockRejectedValueOnce(new Error("offline"));
  const check = () => startCuratedSale(context, io);
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  mockClient.getTransactionReceipt.mockResolvedValueOnce({ ...receipt, logs: startReceipt(token, [10n]).logs });
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  mockClient.getBlock.mockResolvedValue({ number: 19n, hash: blockHash });
  mockClient.getTransaction.mockResolvedValueOnce({ ...submitted, input: "0xabcd" });
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  mockClient.getBlock.mockResolvedValueOnce({ number: 19n, hash: zeroHash });
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  expect(context.tokenId).toBeUndefined();
  jest.mocked(mintedTokenFromItem).mockResolvedValueOnce(0n);
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(check()).resolves.toBe(false);
  expect(context.tokenId).toBe(8n);
  expect(io.send).toHaveBeenCalledTimes(1);
  expect(io.signTypedData).not.toHaveBeenCalled();
});

it("checks the replacement nonce, call, logs and block before recovering a speed-up", async () => {
  const context = {};
  const { saleStarter } = getStreamInstance().addresses;
  const request = { abi: parseAbi(["function start()"]), functionName: "start", address: saleStarter } as const;
  const unknown = Object.assign(new Error("unknown"), { errorName: "creationUnknown", hash: zeroHash });
  keepReplacement(unknown, { hash: transactionHash, nonce: 33, repriced: true });
  const io = { account: token, send: jest.fn().mockRejectedValue(unknown), signTypedData: jest.fn() };
  const send = startSender(io, token, [{ context, itemHash: first, callId: "start:0" }]);
  await expect(send(request, ["start:0"])).rejects.toBe(unknown);
  const submitted = { ...tx, input: encodeFunctionData(request), from: token, to: saleStarter, value: 0n, nonce: 33 };
  const receipt = { ...startReceipt(token, [8n]), from: token, to: saleStarter };
  const check = (minted = 8n) => confirmStart(context, token, first, minted);
  // The original transaction never mined.
  mockClient.getTransaction.mockImplementation(async ({ hash }) => hash === transactionHash ? submitted : null);
  mockClient.getTransactionReceipt.mockImplementation(async ({ hash }) => hash === transactionHash ? receipt : null);
  for (const mismatch of [{ nonce: 34 }, { input: "0xdead" }, { from: zeroAddress }, { chainId: 1 }]) {
    mockClient.getTransaction.mockResolvedValueOnce({ ...submitted, ...mismatch });
    await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  }
  mockClient.getBlock.mockResolvedValueOnce({ number: 19n, hash: zeroHash });
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(check(9n)).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(check(0n)).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(check()).resolves.toBeUndefined();
  expect(io.send).toHaveBeenCalledTimes(1);
  expect(io.signTypedData).not.toHaveBeenCalled();
});

it("accepts an older successful start only with exact events in its canonical auction block", async () => {
  const { context, itemHash, request, saleStarter } = await draftWork();
  const unknown = Object.assign(new Error("unknown"), { errorName: "creationUnknown", hash: transactionHash });
  const io = { account: token, send: jest.fn().mockRejectedValue(unknown), signTypedData: jest.fn() };
  const send = startSender(io, token, [{ context, itemHash, callId: "start:0" }]);
  await expect(send(request, ["start:0"])).rejects.toBe(unknown);
  mockClient.getTransaction.mockResolvedValue({ ...tx, input: encodeFunctionData(request), from: token, to: saleStarter, value: 0n });
  const receipt = { ...startReceipt(token, [8n]), from: token, to: saleStarter };
  mockClient.getTransactionReceipt.mockResolvedValue(receipt);
  mockClient.getBlock.mockRejectedValue(new Error("header unavailable"));
  mockClient.getBlockNumber.mockResolvedValue(84n).mockResolvedValueOnce(83n);
  jest.mocked(mintedTokenFromItem).mockResolvedValue(8n);
  const check = () => startCuratedSale(context, io);
  const pending = () => expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  await pending(); // Exactly 64 blocks behind is still inside the relay window.
  mockClient.getBlock.mockResolvedValueOnce({ number: 19n, hash: zeroHash });
  await pending(); // The relay explicitly contradicted the receipt.
  for (const malformed of [null, {}, { number: "19", hash: blockHash }, { number: 19n }]) {
    mockClient.getBlock.mockResolvedValueOnce(malformed);
    await pending();
  }
  jest.mocked(mintedTokenFromItem).mockResolvedValueOnce(0n);
  await pending();
  expect(mockClient.getLogs).not.toHaveBeenCalled();

  mockClient.getLogs.mockRejectedValueOnce(new Error("RPC unavailable")).mockResolvedValueOnce([])
    .mockResolvedValueOnce([...receipt.logs, ...receipt.logs]);
  await pending();
  await pending();
  await pending();
  const topics = receipt.logs.flatMap((log) => log.topics);
  for (const mismatch of [
    { topics: topics.slice(0, -1) }, { topics: [...topics, zeroHash] }, { topics: topics.map(() => zeroHash) },
    { address: zeroAddress }, { removed: true }, { blockNumber: 20n }, { blockHash: zeroHash },
    { transactionHash: zeroHash }, { transactionIndex: 1 }, { logIndex: 1 }, { data: "0x" }, { topics: [zeroHash] },
  ]) {
    mockClient.getLogs.mockResolvedValueOnce([{ ...receipt.logs[0], ...mismatch }]);
    await pending();
  }
  mockClient.getLogs.mockResolvedValue(receipt.logs);
  for (const invalid of [{ transactionIndex: 3 }, { transactionIndex: undefined }, { logIndex: 3 }, { removed: true }]) {
    mockClient.getTransactionReceipt.mockResolvedValueOnce({
      ...receipt, logs: receipt.logs.map((log) => ({ ...log, ...invalid })),
    });
    await pending();
  }
  expect(context.tokenId).toBeUndefined();
  await expect(check()).resolves.toBe(false);
  expect(context.tokenId).toBe(8n);
  expect(mockClient.getLogs).toHaveBeenLastCalledWith(expect.objectContaining({
    fromBlock: 19n, toBlock: 19n, address: getStreamInstance().addresses.englishAuction,
    event: expect.objectContaining({ name: "SaleStarted" }), strict: true,
  }));
  expect(io.send).toHaveBeenCalledTimes(1);
  expect(io.signTypedData).not.toHaveBeenCalled();
});

it("allows a zero mint retry only for a fresh matching failure, never a cached revert", async () => {
  const context = {};
  const { saleStarter } = getStreamInstance().addresses;
  const request = { abi: parseAbi(["function start()"]), functionName: "start", address: saleStarter } as const;
  const unknown = Object.assign(new Error("unknown"), { errorName: "creationUnknown", hash: transactionHash });
  const io = { account: token, send: jest.fn().mockRejectedValue(unknown) };
  const send = startSender(io, token, [{ context, itemHash: first, callId: "start:0" }]);
  await expect(send(request, ["start:0"])).rejects.toBe(unknown);
  mockClient.getTransaction.mockResolvedValue({ ...tx, input: encodeFunctionData(request), from: token, to: saleStarter, value: 0n });
  mockClient.getTransactionReceipt.mockResolvedValue({ ...startReceipt(token, []), from: token, to: saleStarter, status: "reverted" });
  const check = () => confirmStart(context, token, first, 0n);
  await expect(check()).resolves.toBeUndefined();
  mockClient.getBlock.mockRejectedValueOnce(new Error("outside relay window"));
  await expect(check()).rejects.toMatchObject({ errorName: "pendingStart" });
  expect(mockClient.getBlockNumber).not.toHaveBeenCalled();
  expect(mockClient.getLogs).not.toHaveBeenCalled();
  await expect(confirmStart(context, token, first, 8n)).rejects.toMatchObject({ errorName: "pendingStart" });
  expect(io.send).toHaveBeenCalledTimes(1);
});

async function submit(receipt: TransactionReceipt) {
  const contexts = [{}, {}] as const;
  const io = { account: zeroAddress, send: jest.fn().mockResolvedValue(receipt) };
  const send = startSender(io, token, [
    { context: contexts[0], itemHash: first, callId: "start:0" },
    { context: contexts[1], itemHash: second, callId: "start:1" },
  ]);
  await send({} as StreamTxRequest, ["register", "start:0", "start:1"]);
  expect(io.send).toHaveBeenCalledTimes(1);
  return contexts;
}

it("requires the two exact items and minted IDs in receipt order, without assuming consecutive IDs", async () => {
  const [a, b] = await submit(startReceipt(token, [8n, 12n]));
  await expect(confirmStart(a, token, first, 8n)).resolves.toBeUndefined();
  await expect(confirmStart(b, token, second, 12n)).resolves.toBeUndefined();
  await expect(confirmStart(a, token, first, 12n)).rejects.toThrow();
  await expect(confirmStart(a, token, second, 8n)).rejects.toThrow();
  await expect(confirmStart(a, zeroAddress, first, 8n)).rejects.toThrow();
  await expect(confirmStart(a, token, first, 0n)).rejects.toThrow();
});

it("does not proceed on a missing, ambiguous, removed or foreign start", async () => {
  const valid = startReceipt(token, [8n, 12n]);
  for (const receipt of [
    startReceipt(token, [8n]),
    startReceipt(token, [8n, 8n]),
    startReceipt(token, [8n, 12n, 13n]),
    startReceipt(zeroAddress, [8n, 12n]),
    { ...valid, status: "reverted" as const },
    { ...valid, logs: valid.logs.map((log) => ({ ...log, removed: true })) },
    { ...valid, logs: valid.logs.map((log) => ({ ...log, address: zeroAddress })) },
    { ...valid, logs: valid.logs.map((log) => ({ ...log, transactionHash: zeroHash })) },
  ]) {
    const [a] = await submit(receipt);
    await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  }
});

it("waits for a canonical block on the right network and can recover after an unavailable read", async () => {
  const [a] = await submit(startReceipt(token, [8n, 12n]));
  mockClient.getChainId.mockResolvedValueOnce(1);
  await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  mockClient.getTransaction.mockResolvedValueOnce({ ...tx, blockHash: zeroHash });
  await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  mockClient.getTransaction.mockResolvedValueOnce({ ...tx, hash: zeroHash });
  await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  mockClient.getTransaction.mockResolvedValueOnce({ ...tx, chainId: 1 });
  await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  mockClient.getTransaction.mockResolvedValueOnce({ ...tx, blockNumber: 20n });
  await expect(confirmStart(a, token, first, 8n)).rejects.toThrow();
  mockClient.getBlock.mockResolvedValueOnce({ number: 19n, hash: zeroHash });
  await expect(confirmStart(a, token, first, 8n)).rejects.toMatchObject({ errorName: "pendingStart" });
  expect(mockClient.getBlock).toHaveBeenCalledWith({ blockNumber: 19n });
  expect(mockClient.getLogs).not.toHaveBeenCalled();
  mockClient.getBlock.mockRejectedValueOnce(new Error("outside relay window"));
  mockClient.getBlockNumber.mockResolvedValueOnce(84n);
  mockClient.getLogs.mockResolvedValueOnce(startReceipt(token, [8n, 12n]).logs);
  await expect(confirmStart(a, token, first, 8n)).resolves.toBeUndefined();
  mockClient.getTransaction.mockRejectedValueOnce(new Error("RPC unavailable"));
  await expect(confirmStart(a, token, first, 8n)).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(confirmStart(a, token, first, 8n)).resolves.toBeUndefined();
});
