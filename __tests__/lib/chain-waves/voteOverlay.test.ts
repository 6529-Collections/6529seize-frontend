import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import {
  applyPendingVotes,
  startVoteOverlay,
} from "@/lib/chain-waves/voteOverlay";

let mockFollowed: InBlockRecord[] = [];
const mockChangeListeners = new Set<() => void>();
const mockMoveListeners = new Set<
  (record: InBlockRecord, previous: string, local: boolean) => void
>();
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followedInBlock: () => mockFollowed,
  subscribeInBlockChanges: (listener: () => void) => {
    mockChangeListeners.add(listener);
    return () => mockChangeListeners.delete(listener);
  },
  subscribeInBlock: (
    listener: (record: InBlockRecord, previous: string, local: boolean) => void
  ) => {
    mockMoveListeners.add(listener);
    return () => mockMoveListeners.delete(listener);
  },
}));

const DROP_KEY = [QueryKey.DROP, { drop_id: "d1" }];
/** The connected wallet, as records keep it. */
const VIEWER = "0xaaaa";
const LIST_KEY = [QueryKey.DROPS, { waveId: "w1" }];

/** The drop as 6529.io's index has it: the viewer's old vote of 3. */
const indexed = (): ApiDrop =>
  ({
    id: "d1",
    rating: 10,
    realtime_rating: 10,
    raters_count: 2,
    context_profile_context: { rating: 3, min_rating: 0, max_rating: 50 },
  }) as unknown as ApiDrop;

const vote = (extra: Partial<InBlockRecord> = {}): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "VoteSet",
  expiresAt: 2_000,
  height: 100,
  block: null,
  phase: "in_block",
  resultName: null,
  scope: "d1",
  amount: 5,
  wallet: VIEWER,
  seenAt: 1_000,
  misses: 0,
  lapses: 0,
  ...extra,
});

const shownVote = (client: QueryClient): number | undefined =>
  client.getQueryData<ApiDrop>(DROP_KEY)?.context_profile_context?.rating;

describe("the viewer's votes over 6529.io's lists", () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient();
    client.setQueryData(DROP_KEY, indexed());
    client.setQueryData(LIST_KEY, { pages: [{ drops: [indexed()] }] });
    mockFollowed = [];
    mockChangeListeners.clear();
    mockMoveListeners.clear();
  });

  it("puts a vote over every cached copy of its drop, and only once", () => {
    expect(applyPendingVotes(client, new Map([["d1", 5]]))).toBe(2);
    expect(client.getQueryData<ApiDrop>(DROP_KEY)).toMatchObject({
      rating: 12,
      context_profile_context: { rating: 5 },
    });
    expect(
      client.getQueryData<{ pages: { drops: ApiDrop[] }[] }>(LIST_KEY)?.pages[0]
        ?.drops[0]?.context_profile_context?.rating
    ).toBe(5);
    // The lists have it now: nothing to change.
    expect(applyPendingVotes(client, new Map([["d1", 5]]))).toBe(0);
  });

  // The query cache tells its listeners on the real clock, as in a page.
  const settle = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });

  it("moves each copy from its own totals, keeping its own fields", () => {
    // The list fetched earlier, the drop's own query later: both show the
    // old vote, with different totals and reactions.
    const older = {
      ...indexed(),
      rating: 10,
      raters_count: 2,
      reactions: ["older"],
    } as unknown as ApiDrop;
    const newer = {
      ...indexed(),
      rating: 40,
      realtime_rating: 40,
      raters_count: 6,
      reactions: ["newer"],
    } as unknown as ApiDrop;
    client.setQueryData(LIST_KEY, { pages: [{ drops: [older] }] });
    client.setQueryData(DROP_KEY, newer);
    // A query with no copy of the drop isn't written.
    const OTHER_KEY = [QueryKey.DROPS, { waveId: "w2" }];
    const other = { pages: [{ drops: [{ ...indexed(), id: "d2" }] }] };
    client.setQueryData(OTHER_KEY, other);
    const otherUpdatedAt = client.getQueryState(OTHER_KEY)?.dataUpdatedAt;

    expect(applyPendingVotes(client, new Map([["d1", 5]]))).toBe(2);
    expect(client.getQueryData(DROP_KEY)).toEqual({
      ...newer,
      rating: 42,
      realtime_rating: 42,
      context_profile_context: { rating: 5, min_rating: 0, max_rating: 50 },
    });
    expect(
      client.getQueryData<{ pages: { drops: ApiDrop[] }[] }>(LIST_KEY)?.pages[0]
        ?.drops[0]
    ).toEqual({
      ...older,
      rating: 12,
      realtime_rating: 12,
      context_profile_context: { rating: 5, min_rating: 0, max_rating: 50 },
    });
    expect(client.getQueryData(OTHER_KEY)).toBe(other);
    expect(client.getQueryState(OTHER_KEY)?.dataUpdatedAt).toBe(otherUpdatedAt);
  });

  it("puts a vote back on the one copy a refetch brought back, the list already right", () => {
    applyPendingVotes(client, new Map([["d1", 5]]));
    // Only the drop's own query refetched: the list still shows the vote.
    client.setQueryData(DROP_KEY, indexed());
    expect(applyPendingVotes(client, new Map([["d1", 5]]))).toBe(1);
    expect(shownVote(client)).toBe(5);
    expect(
      client.getQueryData<{ pages: { drops: ApiDrop[] }[] }>(LIST_KEY)?.pages[0]
        ?.drops[0]?.context_profile_context?.rating
    ).toBe(5);
  });

  it("puts a followed vote back after a refetch, and keeps a final one a while", async () => {
    const now = jest.spyOn(Date, "now");
    try {
      now.mockReturnValue(1_000_000);
      mockFollowed = [vote()];
      const stop = startVoteOverlay(client, VIEWER);
      await settle();
      expect(shownVote(client)).toBe(5);

      // A refetch (focus, socket, reload) brings back the index's copy.
      client.setQueryData(DROP_KEY, indexed());
      await settle();
      expect(shownVote(client)).toBe(5);

      // Final: no longer followed, kept until the index has read it.
      mockFollowed = [];
      for (const listener of mockMoveListeners) {
        listener(vote({ phase: "final" }), "in_block", true);
      }
      client.setQueryData(DROP_KEY, indexed());
      await settle();
      expect(shownVote(client)).toBe(5);

      // Two minutes on, the index's copy stands.
      now.mockReturnValue(1_000_000 + 2 * 60 * 1000 + 1);
      client.setQueryData(DROP_KEY, indexed());
      await settle();
      expect(shownVote(client)).toBe(3);
      stop();
    } finally {
      now.mockRestore();
    }
  });

  it("keeps only the viewer's votes, and none with no viewer", async () => {
    mockFollowed = [vote({ wallet: "0xbbbb" })];
    const before = client.getQueryData(DROP_KEY);
    const stopOther = startVoteOverlay(client, VIEWER);
    await settle();
    expect(client.getQueryData(DROP_KEY)).toBe(before);
    stopOther();

    mockFollowed = [vote()];
    const stopNone = startVoteOverlay(client, null);
    await settle();
    expect(client.getQueryData(DROP_KEY)).toBe(before);
    expect(mockChangeListeners.size).toBe(0);
    stopNone();
  });

  it("leaves a drop alone once the lists have the vote", async () => {
    mockFollowed = [vote({ amount: 3 })];
    const before = client.getQueryData(DROP_KEY);
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(client.getQueryData(DROP_KEY)).toBe(before);
    stop();
  });
});
