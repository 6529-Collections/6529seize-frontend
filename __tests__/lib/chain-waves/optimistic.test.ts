import type { ApiCompetitionCreditBudget } from "@/generated/models/ApiCompetitionCreditBudget";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { Hex } from "viem";
import type { ChainTxRead } from "@/lib/chain-identity/gateway";
import { followInBlock } from "@/lib/chain-waves/inBlockWatch";
import {
  budgetAfterVote,
  refreshLinkedPoll,
  scheduleIndexRefresh,
  whenIndexHasRead,
  withViewerVote,
} from "@/lib/chain-waves/optimistic";

const mockReadTx = jest.fn<Promise<ChainTxRead>, [Hex]>();
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { readTx: (txId: Hex) => mockReadTx(txId) },
}));

describe("what the page shows until 6529.io's index reads the block", () => {
  it("moves a drop's total, voters and the viewer's vote", () => {
    const drop = {
      rating: 100,
      realtime_rating: 100,
      raters_count: 3,
      context_profile_context: { rating: 10, max_rating: 50 },
    } as unknown as ApiDrop;
    expect(withViewerVote(drop, 25)).toMatchObject({
      rating: 115,
      realtime_rating: 115,
      raters_count: 3,
      context_profile_context: { rating: 25, max_rating: 50 },
    });
    expect(withViewerVote(drop, 0).raters_count).toBe(2);
    expect(
      withViewerVote(
        { ...drop, context_profile_context: { rating: 0 } } as ApiDrop,
        5
      ).raters_count
    ).toBe(4);
  });

  it("moves a decision's credit by the vote's change in size", () => {
    const budget = {
      current_vote: -10,
      spent: 30,
      remaining: 70,
    } as ApiCompetitionCreditBudget;
    expect(budgetAfterVote(budget, 25)).toMatchObject({
      current_vote: 25,
      spent: 45,
      remaining: 55,
    });
    expect(
      budgetAfterVote({ ...budget, spent: null, remaining: null }, 5)
    ).toMatchObject({ current_vote: 5, spent: null, remaining: null });
  });

  it("refetches later, not at once", async () => {
    jest.useFakeTimers();
    try {
      const refresh = jest.fn().mockResolvedValue(undefined);
      scheduleIndexRefresh(refresh, 1000);
      // The wait starts once the follower has loaded.
      await jest.advanceTimersByTimeAsync(0);
      expect(refresh).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1000);
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves a refresh that fails to the next refetch", async () => {
    jest.useFakeTimers();
    try {
      const throws = jest.fn(() => {
        throw new Error("offline");
      });
      const rejects = jest.fn().mockRejectedValue(new Error("offline"));
      scheduleIndexRefresh(throws, 10);
      scheduleIndexRefresh(rejects, 10);
      await jest.advanceTimersByTimeAsync(0);
      expect(() => jest.advanceTimersByTime(10)).not.toThrow();
      await Promise.resolve();
      expect(throws).toHaveBeenCalledTimes(1);
      expect(rejects).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("waits for the writes this page follows to be final first", async () => {
    jest.useFakeTimers();
    try {
      localStorage.clear();
      const heights = {
        headHeight: 120,
        finalizedHeight: 90,
        finalizedTime: 1,
      };
      followInBlock(`0x${"7e".repeat(32)}`, "VoteSet", 2_000, {
        status: "in_block",
        height: 100,
      });
      const refresh = jest.fn();
      scheduleIndexRefresh(refresh, 1000);
      mockReadTx.mockResolvedValue({
        tx: { status: "in_block", height: 100 },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      expect(refresh).not.toHaveBeenCalled();
      mockReadTx.mockResolvedValue({
        tx: { status: "final", height: 100 },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      expect(refresh).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1000);
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("answers at once for no transaction, or one it doesn't follow", async () => {
    await expect(whenIndexHasRead(undefined)).resolves.toBeNull();
    await expect(whenIndexHasRead(`0x${"5a".repeat(32)}`)).resolves.toBeNull();
  });

  it("waits for a write to be final, then for the index's read, saying each move", async () => {
    jest.useFakeTimers();
    try {
      localStorage.clear();
      const TX = `0x${"6b".repeat(32)}` as const;
      const heights = {
        headHeight: 120,
        finalizedHeight: 90,
        finalizedTime: 1,
      };
      followInBlock(TX, "SubmissionCreate", 2_000, {
        status: "in_block",
        height: 100,
      });
      const phases: string[] = [];
      let outcome: string | null | undefined;
      void whenIndexHasRead(TX, (phase) => phases.push(phase)).then((phase) => {
        outcome = phase;
      });
      mockReadTx.mockResolvedValue({ tx: { status: "pending" }, heights });
      await jest.advanceTimersByTimeAsync(30_000);
      mockReadTx.mockResolvedValue({
        tx: { status: "in_block", height: 104 },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      mockReadTx.mockResolvedValue({
        tx: { status: "final", height: 104 },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      expect(phases).toEqual(["waiting", "in_block", "final"]);
      expect(outcome).toBeUndefined();
      await jest.advanceTimersByTimeAsync(75_000);
      expect(outcome).toBe("final");
    } finally {
      jest.useRealTimers();
    }
  });

  it("says when a block not final refused the write, so a page stops saying done", async () => {
    jest.useFakeTimers();
    try {
      localStorage.clear();
      const TX = `0x${"6c".repeat(32)}` as const;
      const heights = {
        headHeight: 120,
        finalizedHeight: 90,
        finalizedTime: 1,
      };
      followInBlock(TX, "SubmissionCreate", 2_000, {
        status: "in_block",
        height: 100,
      });
      const moves: [string, boolean][] = [];
      let outcome: string | null | undefined;
      void whenIndexHasRead(TX, (phase, refused) =>
        moves.push([phase, refused])
      ).then((phase) => {
        outcome = phase;
      });
      mockReadTx.mockResolvedValue({
        tx: {
          status: "failed",
          height: 101,
          final: false,
          result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
        },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      expect(moves).toEqual([["in_block", true]]);
      // The refusal stands once its block is final.
      mockReadTx.mockResolvedValue({
        tx: {
          status: "failed",
          height: 101,
          result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
        },
        heights,
      });
      await jest.advanceTimersByTimeAsync(15_000);
      expect(moves).toEqual([
        ["in_block", true],
        ["failed", false],
      ]);
      await jest.advanceTimersByTimeAsync(1);
      expect(outcome).toBe("failed");
    } finally {
      jest.useRealTimers();
    }
  });
});

it("rereads a linked Wave poll immediately without waiting on the index", async () => {
  jest.useFakeTimers();
  try {
    const refresh = jest.fn();
    const indexed = jest.fn();
    refreshLinkedPoll(refresh);
    scheduleIndexRefresh(indexed);
    await jest.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(indexed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(74_999);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(indexed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(indexed).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
