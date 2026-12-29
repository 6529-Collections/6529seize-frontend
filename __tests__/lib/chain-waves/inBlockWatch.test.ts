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
const LEASE_KEY = "6529.chainWaves.inBlock.lease.v1";
const MOVES_KEY = "6529.chainWaves.inBlock.moves.v1";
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

  it("resumes an accepted rating after reload, survives missing reads and follows late inclusion", async () => {
    const watch = loadWatch();
    watch.trackSubmittedRating(TX, Date.now() + 3600000, "rating:a", ROOT);
    expect(watch.ratingPending("rating:a")).toBe(true);
    const reload = loadWatch();
    reload.resumeInBlock();
    expect(reload.ratingPending("rating:a")).toBe(true);
    expect(reload.ratingPending("rating:b")).toBe(false);
    mockReadTx
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ tx: null, heights });
    jest.clearAllTimers();
    const resumed = loadWatch();
    resumed.resumeInBlock();
    await tick();
    await tick();
    expect(resumed.ratingPending("rating:a")).toBe(true);
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 110 },
      heights,
    });
    await tick();
    expect(resumed.followedInBlock()[0]?.phase).toBe("in_block");
    expect(resumed.ratingPending("rating:a")).toBe(false);
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 110 },
      heights,
    });
    await tick();
    expect(resumed.followedInBlock()).toHaveLength(0);
  });

  it("hands off at timeout and releases a stale rating on final refusal", async () => {
    const watch = loadWatch();
    watch.trackSubmittedRating(TX, Date.now() + 3600000, "rating:a", ROOT);
    await tick();
    expect(mockReadTx).not.toHaveBeenCalled();
    watch.finishRatingWait(TX, false);
    mockReadTx.mockResolvedValue({
      tx: {
        status: "failed",
        final: true,
        result: { code: "0x1001", name: "STALE_VERSION", detail: 458752 },
      },
      heights,
    });
    await tick();
    expect(watch.ratingPending("rating:a")).toBe(false);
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

  /** Follows TX from height 100, and registers a refresh behind it. */
  const followWithRefresh = (watch: Watch, expiresAt = 2_000) => {
    watch.followInBlock(TX, "VoteSet", expiresAt, {
      status: "in_block",
      height: 100,
    });
    const refresh = jest.fn();
    watch.afterInBlockSettled(refresh);
    return refresh;
  };

  it("runs the refresh once the write is refused in a block", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch);
    mockReadTx.mockResolvedValue({
      tx: {
        status: "failed",
        height: 100,
        result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
      },
      heights,
    });
    const outcome = watch.inBlockOutcome(TX);
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(outcome).resolves.toBe("failed");
  });

  it("doesn't hold the refresh for a write whose block wasn't kept", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch);
    mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
    await tick();
    expect(refresh).not.toHaveBeenCalled();
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("runs the refresh once the write's time passed on the chain", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch, 2_000);
    const outcome = watch.inBlockOutcome(TX);
    mockReadTx.mockResolvedValue({
      tx: null,
      heights: { ...heights, finalizedTime: 2_000 },
    });
    await tick();
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(outcome).resolves.toBe("lapsed");
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("stops following when its time runs out, and runs the refresh", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch);
    const outcome = watch.inBlockOutcome(TX);
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    jest.setSystemTime(Date.now() + 2 * 60 * 60 * 1000 + 1);
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(outcome).resolves.toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("follows a write at least an hour past its expiry", async () => {
    const watch = loadWatch();
    const expiresAt = Date.now() + 3 * 60 * 60 * 1000;
    watch.followInBlock(TX, "VoteSet", expiresAt, {
      status: "in_block",
      height: 100,
    });
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    jest.setSystemTime(expiresAt + 59 * 60 * 1000);
    await tick();
    expect(localStorage.getItem(KEY)).not.toBeNull();
    jest.setSystemTime(expiresAt + 61 * 60 * 1000);
    await tick();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("counts a stored time ahead of the clock from now", async () => {
    const now = Date.now();
    localStorage.setItem(
      KEY,
      JSON.stringify([
        {
          txId: TX,
          primaryType: "VoteSet",
          expiresAt: 2_000,
          height: 100,
          block: null,
          phase: "in_block",
          resultName: null,
          seenAt: now + 10 * 60 * 60 * 1000,
          misses: 0,
          lapses: 0,
        },
      ])
    );
    const watch = loadWatch();
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    watch.resumeInBlock();
    // Kept before the signing wallet was: no page counts it as its viewer's.
    expect(watch.followedInBlock()[0]?.wallet).toBeNull();
    jest.setSystemTime(now + 2 * 60 * 60 * 1000 + 1);
    await tick();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("runs a refresh after its longest wait even while the block isn't final", async () => {
    const watch = loadWatch();
    const expiresAt = Date.now() + 60 * 60 * 1000;
    watch.followInBlock(TX, "VoteSet", expiresAt, {
      status: "in_block",
      height: 100,
    });
    const refresh = jest.fn();
    watch.afterInBlockSettled(refresh);
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await jest.advanceTimersByTimeAsync(30 * 60 * 1000 - POLL_MS);
    expect(refresh).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(POLL_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("answers at once for a write it doesn't follow", async () => {
    await expect(loadWatch().inBlockOutcome(TX)).resolves.toBeNull();
  });

  it("says final for a write whose block is final", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "SubmissionCreate", 2_000, {
      status: "in_block",
      height: 100,
    });
    const outcome = watch.inBlockOutcome(TX);
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 100 },
      heights,
    });
    await tick();
    await expect(outcome).resolves.toBe("final");
  });

  it("reads at most ten writes a poll, the least recently read first", async () => {
    const watch = loadWatch();
    const ids: Hex[] = [];
    for (let i = 0; i < 12; i += 1) {
      const id: Hex = `0x${i.toString(16).padStart(2, "0").repeat(32)}`;
      ids.push(id);
      watch.followInBlock(id, "VoteSet", 2_000, {
        status: "in_block",
        height: 100,
      });
      jest.setSystemTime(Date.now() + 1000);
    }
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await tick();
    expect(mockReadTx).toHaveBeenCalledTimes(10);
    expect(mockReadTx.mock.calls.map(([id]) => id)).toEqual(ids.slice(0, 10));
    // The two not read yet go first next time: none waits behind the rest.
    await tick();
    expect(mockReadTx.mock.calls.slice(10, 12).map(([id]) => id)).toEqual(
      ids.slice(10, 12)
    );
  });

  it("keeps a write followed while a poll reads, with storage blocked", async () => {
    const watch = loadWatch();
    const OTHER: Hex = `0x${"5a".repeat(32)}`;
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const get = jest
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    const set = jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    try {
      mockReadTx.mockImplementationOnce(async () => {
        watch.followInBlock(OTHER, "VoteSet", 2_000, {
          status: "in_block",
          height: 100,
        });
        return { tx: { status: "in_block", height: 100 }, heights };
      });
      mockReadTx.mockResolvedValue({
        tx: { status: "in_block", height: 100 },
        heights,
      });
      await tick();
      await tick();
      expect(mockReadTx).toHaveBeenCalledWith(OTHER);
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });

  it("takes up no stored record with a phase it doesn't know", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify([
        {
          txId: TX,
          primaryType: "VoteSet",
          expiresAt: 2_000,
          height: 100,
          block: null,
          phase: "bogus",
          resultName: null,
          seenAt: Date.now(),
          misses: 0,
          lapses: 0,
        },
      ])
    );
    const watch = loadWatch();
    watch.resumeInBlock();
    await tick();
    expect(mockReadTx).not.toHaveBeenCalled();
  });

  it("runs a refresh again when a write whose block wasn't kept goes back into one", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch);
    mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
    await tick();
    await tick();
    // Waiting: the refresh ran without it.
    expect(refresh).toHaveBeenCalledTimes(1);
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 104 },
      heights,
    });
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 104 },
      heights,
    });
    await tick();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("says final at once for a write already final when it returned", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "SubmissionCreate", 2_000, {
      status: "final",
      height: 100,
    });
    await expect(watch.inBlockOutcome(TX)).resolves.toBe("final");
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("keeps an already-final vote once without a move, poll or longer lifetime", async () => {
    const watch = loadWatch();
    const moves = jest.fn();
    const stop = watch.subscribeInBlock(moves);
    const keptKey = "6529.chainWaves.keptVotes.v1";
    const now = Date.now();
    const follow = () =>
      watch.followInBlock(
        TX,
        "VoteSet",
        now + 60_000,
        { status: "final", height: 100 },
        { wallet: "0xAaAA", scope: "drop-1", amount: 5 }
      );
    follow();
    await tick();
    follow();

    expect(JSON.parse(localStorage.getItem(keptKey) ?? "[]")).toEqual([
      {
        txId: TX,
        dropId: "drop-1",
        amount: 5,
        wallet: "0xaaaa",
        seenAt: now,
        until: now + 10 * 60 * 1000,
      },
    ]);
    await expect(watch.inBlockOutcome(TX)).resolves.toBe("final");
    expect(watch.followedInBlock()).toEqual([]);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem(MOVES_KEY)).toBeNull();
    expect(mockReadTx).not.toHaveBeenCalled();
    expect(moves).not.toHaveBeenCalled();
    stop();
  });

  it("never keeps refusals, incomplete votes or other writes as final votes", () => {
    const watch = loadWatch();
    const about = { wallet: "0xaaaa", scope: "drop-1", amount: 5 };
    const status = { status: "final", height: 100 } as const;
    watch.followInBlock(
      TX,
      "VoteSet",
      2_000,
      { status: "failed", height: 100 },
      about
    );
    watch.followInBlock(TX, "VoteSet", 2_000, { status: "final" }, about);
    watch.followInBlock(TX, "VoteSet", 2_000, status, {
      ...about,
      wallet: null,
    });
    watch.followInBlock(TX, "VoteSet", 2_000, status, {
      ...about,
      amount: null,
    });
    watch.followInBlock(TX, "VoteSet", 2_000, status, {
      ...about,
      scope: null,
    });
    watch.followInBlock(TX, "SubmissionCreate", 2_000, status, about);
    expect(localStorage.getItem("6529.chainWaves.keptVotes.v1")).toBeNull();
  });

  it("keeps what the page says a write is about", () => {
    const watch = loadWatch();
    watch.followInBlock(
      TX,
      "VoteSet",
      2_000,
      { status: "in_block", height: 100 },
      { scope: "drop-1", amount: 7 }
    );
    expect(watch.followedInBlock()).toEqual([
      expect.objectContaining({ scope: "drop-1", amount: 7 }),
    ]);
  });

  it("reads in one tab at a time", async () => {
    const first = loadWatch();
    const second = loadWatch();
    first.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    second.resumeInBlock();
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await tick();
    // One tab took the lease and read; the other waited for its word.
    expect(mockReadTx).toHaveBeenCalledTimes(1);
  });

  it("leaves the reading to a tab whose lease still runs", async () => {
    localStorage.setItem(
      LEASE_KEY,
      JSON.stringify({
        tab: "other",
        until: Date.now() + 60_000,
        visible: true,
      })
    );
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await tick();
    expect(mockReadTx).not.toHaveBeenCalled();
    // The other tab stopped renewing: this one reads.
    jest.setSystemTime(Date.now() + 60_000);
    await tick();
    expect(mockReadTx).toHaveBeenCalledTimes(1);
  });

  it("renews its lease before each read, so slow reads keep it", async () => {
    const watch = loadWatch();
    const OTHER: Hex = `0x${"5a".repeat(32)}`;
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    watch.followInBlock(OTHER, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const leaseLeft: number[] = [];
    mockReadTx.mockImplementation(async () => {
      const lease = JSON.parse(localStorage.getItem(LEASE_KEY) ?? "null");
      leaseLeft.push(lease.until - Date.now());
      // A slow gateway: each read takes most of the lease's time.
      await new Promise((resolve) => {
        setTimeout(resolve, 40_000);
      });
      return { tx: { status: "in_block", height: 100 }, heights };
    });
    await tick();
    await jest.advanceTimersByTimeAsync(80_000);
    expect(leaseLeft).toEqual([3 * POLL_MS, 3 * POLL_MS]);
  });

  it("keeps and tells nothing it read once another tab took the reading over", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const moves: string[] = [];
    watch.subscribeInBlock((record) => moves.push(record.phase));
    mockReadTx.mockImplementation(async () => {
      // A visible tab takes the lease while this one reads.
      localStorage.setItem(
        LEASE_KEY,
        JSON.stringify({
          tab: "other",
          until: Date.now() + 60_000,
          visible: true,
        })
      );
      return { tx: { status: "final", height: 100 }, heights };
    });
    await tick();
    expect(moves).toEqual([]);
    expect(localStorage.getItem(MOVES_KEY)).toBeNull();
    // The other tab reads it from storage and tells the move.
    expect(JSON.parse(localStorage.getItem(KEY) ?? "[]")).toEqual([
      expect.objectContaining({ txId: TX, phase: "in_block" }),
    ]);
  });

  it("hands the reading over when the tab goes away, and says when it is hidden", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 100 },
      heights,
    });
    await tick();
    expect(JSON.parse(localStorage.getItem(LEASE_KEY) ?? "null")).toMatchObject(
      {
        visible: true,
      }
    );
    const visibility = jest
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      expect(
        JSON.parse(localStorage.getItem(LEASE_KEY) ?? "null")
      ).toMatchObject({ visible: false });
    } finally {
      visibility.mockRestore();
    }
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem(LEASE_KEY)).toBeNull();
  });

  it("tells when a block not final refuses it, and when that gives way to one that took it", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const moves: [string, string, boolean][] = [];
    watch.subscribeInBlock((record, previous, _local, wasRefused) => {
      moves.push([previous, record.phase, wasRefused]);
    });
    // Refused in a block the node says isn't final: a move, so the pages
    // stop saying it is done.
    mockReadTx.mockResolvedValue({
      tx: {
        status: "failed",
        height: 101,
        final: false,
        result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
      },
      heights,
    });
    await tick();
    expect(moves).toEqual([["in_block", "in_block", false]]);
    expect(watch.followedInBlock()[0]?.resultName).toBe("STALE_VERSION");
    // Refused again: no new move.
    await tick();
    expect(moves).toHaveLength(1);
    // A later block took it OK: the refusal didn't stand.
    mockReadTx.mockResolvedValue({
      tx: { status: "in_block", height: 102 },
      heights,
    });
    await tick();
    expect(moves).toEqual([
      ["in_block", "in_block", false],
      ["in_block", "in_block", true],
    ]);
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 102 },
      heights,
    });
    await tick();
    expect(moves).toEqual([
      ["in_block", "in_block", false],
      ["in_block", "in_block", true],
      ["in_block", "final", false],
    ]);
  });

  it("tells a write waiting for a block that a block not final refused it", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const moves: [string, string, string | null][] = [];
    watch.subscribeInBlock((record, previous) => {
      moves.push([previous, record.phase, record.resultName]);
    });
    mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
    await tick();
    await tick();
    mockReadTx.mockResolvedValue({
      tx: {
        status: "failed",
        height: 103,
        final: false,
        result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
      },
      heights,
    });
    await tick();
    expect(moves).toEqual([
      ["in_block", "waiting", null],
      ["waiting", "in_block", "STALE_VERSION"],
    ]);
  });

  it("doesn't take up a write the reading tab settled", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    const outcome = watch.inBlockOutcome(TX);
    // Another tab reads: it settled the write, told the move, then removed
    // the write from storage, and this tab polls before it hears either.
    localStorage.setItem(
      LEASE_KEY,
      JSON.stringify({
        tab: "other",
        until: Date.now() + 60_000,
        visible: true,
      })
    );
    localStorage.setItem(
      MOVES_KEY,
      JSON.stringify({
        tab: "other",
        seq: 1,
        at: Date.now(),
        moves: [
          {
            record: { ...watch.followedInBlock()[0], phase: "final" },
            previous: "in_block",
          },
        ],
      })
    );
    localStorage.removeItem(KEY);
    await tick();
    expect(mockReadTx).not.toHaveBeenCalled();
    expect(watch.followedInBlock()).toEqual([]);
    expect(localStorage.getItem(KEY)).toBeNull();
    // Its waiter hears how it ended, not that it is no longer followed.
    await expect(outcome).resolves.toBe("final");
  });

  it("doesn't replay an old moves message left in storage", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    localStorage.setItem(
      LEASE_KEY,
      JSON.stringify({
        tab: "other",
        until: Date.now() + 60_000,
        visible: true,
      })
    );
    // A message from long ago says this write went final; storage lost it.
    localStorage.setItem(
      MOVES_KEY,
      JSON.stringify({
        tab: "other",
        seq: 1,
        at: Date.now() - 10 * 60 * 1000,
        moves: [
          {
            record: { ...watch.followedInBlock()[0], phase: "final" },
            previous: "in_block",
          },
        ],
      })
    );
    localStorage.removeItem(KEY);
    await tick();
    // Still followed, and put back: nothing current settled it.
    expect(watch.followedInBlock()).toEqual([
      expect.objectContaining({ txId: TX, phase: "in_block" }),
    ]);
  });

  it("puts back its own write that a crossing save from another tab dropped", () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    // Another tab saved a list it read before this tab's write was there.
    localStorage.setItem(KEY, "[]");
    // (Earlier tests' followers hear the event too, so other writes may
    // come back beside it.)
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    expect(watch.followedInBlock()).toEqual(
      expect.arrayContaining([expect.objectContaining({ txId: TX })])
    );
    expect(JSON.parse(localStorage.getItem(KEY) ?? "[]")).toEqual(
      expect.arrayContaining([expect.objectContaining({ txId: TX })])
    );
  });

  it("takes up storage's copy of a write on resuming, which another tab moved on", () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    // Another tab found its block not kept; this tab hasn't heard yet.
    localStorage.setItem(
      KEY,
      JSON.stringify([{ ...watch.followedInBlock()[0], phase: "waiting" }])
    );
    watch.resumeInBlock();
    expect(watch.followedInBlock()).toEqual([
      expect.objectContaining({ txId: TX, phase: "waiting" }),
    ]);
  });

  it("hears a move another tab saw, without telling the sender again", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "SubmissionCreate", 2_000, {
      status: "in_block",
      height: 100,
    });
    const moves: [string, string, boolean][] = [];
    watch.subscribeInBlock((record, previous, local) => {
      moves.push([previous, record.phase, local]);
    });
    const outcome = watch.inBlockOutcome(TX);
    const record = {
      ...watch.followedInBlock()[0],
      phase: "final",
    };
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: MOVES_KEY,
        newValue: JSON.stringify({
          tab: "other",
          seq: 1,
          moves: [{ record, previous: "in_block" }],
        }),
      })
    );
    expect(moves).toEqual([["in_block", "final", false]]);
    await expect(outcome).resolves.toBe("final");
    expect(watch.followedInBlock()).toEqual([]);
  });

  it("tells the other tabs each move it saw", async () => {
    const watch = loadWatch();
    watch.followInBlock(TX, "VoteSet", 2_000, {
      status: "in_block",
      height: 100,
    });
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 100 },
      heights,
    });
    await tick();
    const told = JSON.parse(localStorage.getItem(MOVES_KEY) ?? "null");
    expect(told).toMatchObject({
      moves: [{ previous: "in_block", record: { txId: TX, phase: "final" } }],
    });
  });

  it("stops a refresh listening for a return once its writes are past their time", async () => {
    const watch = loadWatch();
    const refresh = followWithRefresh(watch);
    mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
    await tick();
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
    // Its time to follow runs out while it waits for a block.
    jest.setSystemTime(Date.now() + 3 * 60 * 60 * 1000);
    await tick();
    expect(watch.followedInBlock()).toEqual([]);
    // A later write going final from waiting doesn't run it again.
    const OTHER: Hex = `0x${"5a".repeat(32)}`;
    watch.followInBlock(OTHER, "VoteSet", Date.now() + 60_000, {
      status: "in_block",
      height: 100,
    });
    await tick();
    await tick();
    // Final straight from waiting: a refresh still listening would run.
    mockReadTx.mockResolvedValue({
      tx: { status: "final", height: 104 },
      heights,
    });
    await tick();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
