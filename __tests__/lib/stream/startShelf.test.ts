/**
 * @jest-environment node
 */
import { isContractRevert } from "@6529-collections/stream-sdk";

import type { PendingStart } from "@/lib/stream/startFile";
import { publishStartedWork } from "@/lib/stream/startShelf";

const mockRead = jest.fn();
const mockCheck = jest.fn();
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => ({ readContract: mockRead, simulateContract: mockCheck }),
}));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({ addresses: { contentStore: "0xc", workFacts: "0xf" } }),
}));
jest.mock("@/lib/stream/abis", () => ({ contentStoreAbi: [], streamAbi: [], workFactsAbi: [] }));
jest.mock("@/lib/stream/create", () => ({}));
jest.mock("@/lib/stream/startFile", () => ({}));
jest.mock("@/lib/stream/streamTx", () => ({ streamTx: (input: unknown) => input }));
jest.mock("@6529-collections/stream-sdk", () => ({ ...jest.requireActual("@6529-collections/stream-sdk"), isContractRevert: jest.fn() }));

const work = { token: "0x10", itemHash: "0xabc", media: [{ fileId: "0x2" }] } as unknown as PendingStart;
const io = { account: "0x33" as const, send: jest.fn() };
const opened = { opened: true, onChainComplete: false };

beforeEach(() => {
  io.send.mockReset();
  mockRead.mockReset().mockResolvedValueOnce("0xABC").mockResolvedValueOnce(opened);
  mockCheck.mockReset();
  jest.mocked(isContractRevert).mockReturnValue(false);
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
