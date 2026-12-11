import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { runChainWrite, type ChainSigning } from "@/lib/chain-waves/signing";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getStatus: jest.fn() },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  followRefusedNotFinal: jest.fn(async () => false),
}));

const getStatus = chainGateway.getStatus as jest.Mock;
const run = runOperation as jest.Mock;

const WALLET = "0x1111111111111111111111111111111111111111";
const DRAFT = { txId: `0x${"77".repeat(32)}` };

const sign = jest.fn();
const signing: ChainSigning = {
  actor: { kind: "wallet", address: WALLET },
  signer: { keyType: 1, sign },
};
const build = jest.fn(() => ({
  request: {},
  primaryType: "VoteSet",
}));

const write = (signal?: AbortSignal) =>
  runChainWrite(build as never, signing, "included", signal);

beforeEach(() => {
  jest.clearAllMocks();
  run.mockResolvedValue({ draft: DRAFT, status: { status: "in_block" } });
});

describe("a waves write while the gateway catches up", () => {
  it("is held before its draft: no wallet prompt, nothing signed or sent", async () => {
    getStatus.mockResolvedValue({
      ready: false,
      notReady: "the head is more than 15 slots behind",
    });

    const held = write();
    await expect(held).rejects.toBeInstanceOf(ChainOperationError);
    await expect(held).rejects.toMatchObject({ reason: "not_ready" });
    expect(build).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(sign).not.toHaveBeenCalled();
  });

  it("runs once the gateway is ready", async () => {
    getStatus.mockResolvedValue({ ready: true });

    await expect(write()).resolves.toBe(DRAFT);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs when the status doesn't say, as an older gateway's doesn't", async () => {
    getStatus.mockResolvedValue({ ruleVersion: 16 });

    await expect(write()).resolves.toBe(DRAFT);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs when the status can't be read: a draft fails on its own if the gateway is down", async () => {
    getStatus.mockRejectedValue(new Error("status unavailable"));

    await expect(write()).resolves.toBe(DRAFT);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("stops when the page cancels the write during the status read", async () => {
    const controller = new AbortController();
    const aborted = new DOMException("aborted", "AbortError");
    getStatus.mockImplementation(async () => {
      controller.abort();
      throw aborted;
    });

    await expect(write(controller.signal)).rejects.toBe(aborted);
    expect(run).not.toHaveBeenCalled();
  });
});
