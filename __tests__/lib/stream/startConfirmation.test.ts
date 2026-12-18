/**
 * @jest-environment node
 */
import { zeroAddress, zeroHash, type TransactionReceipt } from "viem";

import { getStreamInstance } from "@/lib/stream/instances";
import { confirmStart, startSender } from "@/lib/stream/startConfirmation";
import type { StreamTxRequest } from "@/lib/stream/streamTx";
import { blockHash, startReceipt, transactionHash } from "./fixtures/startReceipt";

const mockClient = { getChainId: jest.fn(), getTransaction: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({ getStreamClient: () => mockClient }));

const token = getStreamInstance().addresses.stream;
const first = "0x11";
const second = "0x22";
const tx = { hash: transactionHash, blockHash, blockNumber: 19n, chainId: 11_155_111 };

beforeEach(() => {
  mockClient.getChainId.mockReset().mockResolvedValue(11_155_111);
  mockClient.getTransaction.mockReset().mockResolvedValue(tx);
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
