import type { Hex } from "viem";
import type { ChainTxRead } from "@/lib/chain-identity/gateway";

const mockReadTx = jest.fn<Promise<ChainTxRead>, [Hex]>();
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { readTx: (txId: Hex) => mockReadTx(txId) },
}));

type Watch = typeof import("@/lib/chain-waves/inBlockWatch");

const TX: Hex = `0x${"7e".repeat(32)}`;
const ROOT: Hex = `0x${"aa".repeat(32)}`;
const KEY = "6529.chainWaves.inBlock.v1";
const POLL_MS = 15_000;
const heights = { headHeight: 120, finalizedHeight: 90, finalizedTime: 1 };

const loadWatch = (): Watch => {
  let watch: Watch | undefined;
  jest.isolateModules(() => {
    watch = jest.requireActual<Watch>("@/lib/chain-waves/inBlockWatch");
  });
  return watch as Watch;
};

/** Runs one poll and the reads it awaits. */
const tick = async () => {
  await jest.advanceTimersByTimeAsync(POLL_MS);
};

describe("following writes a block took", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    mockReadTx.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps the record, says each move, and drops it once final", async () => {
    const watch = loadWatch();
    const moves: string[] = [];
    watch.subscribeInBlock((record, previous) => {
      moves.push(`${previous}->${record.phase}`);
    });
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
      block: ROOT,
    });
    expect(JSON.parse(localStorage.getItem(KEY) ?? "[]")).toEqual([
      expect.objectContaining({ txId: TX, height: 100, block: ROOT }),
    ]);

    mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
    await tick();
    await tick();
    expect(moves).toEqual(["in_block->waiting"]);

    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 104 },
      heights,
    });
    await tick();
    expect(moves).toEqual(["in_block->waiting", "waiting->final"]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("reads nothing for a status with no block", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, { status: "pending" });
    await tick();
    expect(mockReadTx).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("goes on after a read that fails", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    mockReadTx.mockRejectedValueOnce(new Error("offline"));
    await tick();
    expect(localStorage.getItem(KEY)).not.toBeNull();
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 100 },
      heights,
    });
    await tick();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("takes up what a reload left", async () => {
    loadWatch().followInBlock(TX, "SubmissionCreate", 2_000, {
      status: "in_block",
      height: 100,
    });
    // A new page: the module starts empty and reads the storage.
    jest.clearAllTimers();
    const reloaded = loadWatch();
    const moves: string[] = [];
    reloaded.subscribeInBlock((record) => moves.push(record.phase));
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 100 },
      heights,
    });
    reloaded.resumeInBlock();
    await tick();
    expect(moves).toEqual(["final"]);
  });

  it("runs a waiting refresh once nothing followed is on its way", async () => {
    const watch = loadWatch();
    const run = jest.fn();
    watch.afterInBlockSettled(run);
    expect(run).toHaveBeenCalledTimes(1);

    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const later = jest.fn();
    watch.afterInBlockSettled(later);
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await tick();
    expect(later).not.toHaveBeenCalled();
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 100 },
      heights,
    });
    await tick();
    expect(later).toHaveBeenCalledTimes(1);
  });
});
