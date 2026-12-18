/**
 * @jest-environment node
 */
import { encodeFunctionData, parseAbi, zeroAddress, zeroHash, type TransactionReceipt } from "viem";

import { toStoredFile } from "@/lib/stream/content";
import { mintedTokenFromItem } from "@/lib/stream/contentRelease";
import { fileIdOf } from "@/lib/stream/create";
import { startCuratedSale, type CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { getStreamInstance } from "@/lib/stream/instances";
import { buildItem, itemHashOf, mediaListOf, oneItemPackageRoot } from "@/lib/stream/item";
import { confirmStart, startSender } from "@/lib/stream/startConfirmation";
import type { StreamTxRequest } from "@/lib/stream/streamTx";
import { blockHash, startReceipt, transactionHash } from "./fixtures/startReceipt";

const mockClient = { getChainId: jest.fn(), getTransaction: jest.fn(), getTransactionReceipt: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/contentRelease", () => ({ mintedTokenFromItem: jest.fn() }));
jest.mock("@/lib/stream/clientSource", () => ({ getStreamClient: () => mockClient }));

const token = getStreamInstance().addresses.stream;
const first = "0x11";
const second = "0x22";
const tx = { hash: transactionHash, blockHash, blockNumber: 19n, chainId: 11_155_111 };

beforeEach(() => {
  mockClient.getChainId.mockReset().mockResolvedValue(11_155_111);
  mockClient.getTransaction.mockReset().mockResolvedValue(tx);
});

it("holds a single uncertain start until the exact call, auction receipt and block agree with the minted item", async () => {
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
  await expect(check()).resolves.toBe(false);
  expect(context.tokenId).toBe(8n);
  expect(io.send).toHaveBeenCalledTimes(1);
  expect(io.signTypedData).not.toHaveBeenCalled();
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
  mockClient.getTransaction.mockRejectedValueOnce(new Error("RPC unavailable"));
  await expect(confirmStart(a, token, first, 8n)).rejects.toMatchObject({ errorName: "pendingStart" });
  await expect(confirmStart(a, token, first, 8n)).resolves.toBeUndefined();
});
