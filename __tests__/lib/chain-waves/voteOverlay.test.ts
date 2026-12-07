import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import {
  applyPendingVotes,
  startVoteOverlay,
} from "@/lib/chain-waves/voteOverlay";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { followDecisionHead } from "@/lib/chain-waves/headBoard";
import { viewerVoteAt } from "@/lib/chain-waves/headCache";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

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
/** Where the final votes kept over the lists are stored. */
const KEPT_KEY = "6529.chainWaves.keptVotes.v1";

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
    localStorage.clear();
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

  /** What 6529.io's index sends for the drop: the viewer's vote at `rating`. */
  const fetchDrop = (rating: number) =>
    client.fetchQuery({
      queryKey: DROP_KEY,
      queryFn: async () => ({
        ...indexed(),
        context_profile_context: { rating, min_rating: 0, max_rating: 50 },
      }),
      staleTime: 0,
    });

  /** The follower says the vote's block is final. */
  const finalize = (extra: Partial<InBlockRecord> = {}) => {
    mockFollowed = [];
    for (const listener of mockMoveListeners) {
      listener(vote({ phase: "final", ...extra }), "in_block", true);
    }
  };

  const keptCount = (): number =>
    (JSON.parse(localStorage.getItem(KEPT_KEY) ?? "[]") as unknown[]).length;

  it("puts a followed vote back after a refetch, and keeps a final one until a list 6529.io sends shows it", async () => {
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
      finalize();
      client.setQueryData(DROP_KEY, indexed());
      await settle();
      expect(shownVote(client)).toBe(5);

      // Five minutes on, the index still has the old vote: still kept.
      now.mockReturnValue(1_000_000 + 5 * 60 * 1000);
      await fetchDrop(3);
      await settle();
      expect(shownVote(client)).toBe(5);

      // A list with the vote: the index has it, and it is no longer kept.
      await fetchDrop(5);
      await settle();
      expect(keptCount()).toBe(0);
      client.setQueryData(DROP_KEY, indexed());
      await settle();
      expect(shownVote(client)).toBe(3);
      stop();
    } finally {
      now.mockRestore();
    }
  });

  it("keeps a final vote across a reload and in every tab, and for ten minutes at most", async () => {
    const now = jest.spyOn(Date, "now");
    try {
      now.mockReturnValue(1_000_000);
      const first = startVoteOverlay(client, VIEWER);
      finalize();
      // Another tab hears the same move: the vote is kept once.
      finalize();
      await settle();
      first();
      expect(keptCount()).toBe(1);

      // A reload: a new page, the index's copy, the vote kept.
      client.setQueryData(DROP_KEY, indexed());
      const second = startVoteOverlay(client, VIEWER);
      await settle();
      expect(shownVote(client)).toBe(5);
      second();

      // Ten minutes after final, no list having shown it: no longer kept.
      now.mockReturnValue(1_000_000 + 10 * 60 * 1000 + 1);
      client.setQueryData(DROP_KEY, indexed());
      const third = startVoteOverlay(client, VIEWER);
      await settle();
      expect(shownVote(client)).toBe(3);
      third();
    } finally {
      now.mockRestore();
    }
  });

  it("keeps one vote per drop, the newest, so an older one never comes back", async () => {
    const stop = startVoteOverlay(client, VIEWER);
    // 5, then 7, both final before any list shows either.
    finalize({ txId: `0x${"51".repeat(32)}` as Hex, amount: 5, seenAt: 1_000 });
    finalize({ txId: `0x${"52".repeat(32)}` as Hex, amount: 7, seenAt: 2_000 });
    // The first again from another tab, late: still not kept over the 7.
    finalize({ txId: `0x${"51".repeat(32)}` as Hex, amount: 5, seenAt: 1_000 });
    await settle();
    expect(keptCount()).toBe(1);
    expect(shownVote(client)).toBe(7);

    await fetchDrop(7);
    await settle();
    expect(keptCount()).toBe(0);
    expect(shownVote(client)).toBe(7);
    stop();
  });

  it("doesn't take a list's earlier pages, loaded before, for what 6529.io just sent", async () => {
    const stop = startVoteOverlay(client, VIEWER);
    finalize();
    await settle();
    expect(keptCount()).toBe(1);
    // Another page loads: the earlier one, with the overlay's 5, is the
    // same object as before.
    const query = client.getQueryCache().find({ queryKey: LIST_KEY });
    const before = query?.state.data as { pages: unknown[] };
    query?.setData({ pages: [...before.pages, { drops: [] }] });
    await settle();
    expect(keptCount()).toBe(1);
    stop();
  });

  it("keeps a vote once across two tabs sharing storage, and clears it in both", async () => {
    const first = startVoteOverlay(client, VIEWER);
    const otherClient = new QueryClient();
    otherClient.setQueryData(DROP_KEY, indexed());
    const second = startVoteOverlay(otherClient, VIEWER);
    // Both tabs hear the move.
    finalize();
    await settle();
    expect(keptCount()).toBe(1);
    expect(shownVote(client)).toBe(5);
    expect(shownVote(otherClient)).toBe(5);

    // One tab's list shows it: the other reads the storage and lets it go.
    await fetchDrop(5);
    await settle();
    expect(keptCount()).toBe(0);
    otherClient.setQueryData(DROP_KEY, indexed());
    await settle();
    expect(shownVote(otherClient)).toBe(3);
    first();
    second();
  });

  it("drops only the viewer's kept votes by the viewer's lists, and never keeps a refusal", async () => {
    const stop = startVoteOverlay(client, VIEWER);
    // Another wallet's final vote of 5, and the viewer's list showing 5.
    finalize({ wallet: "0xbbbb" });
    await settle();
    await fetchDrop(5);
    await settle();
    expect(keptCount()).toBe(1);
    stop();
    localStorage.clear();

    // A refusal never reaches "final": nothing is kept for it.
    const again = startVoteOverlay(client, VIEWER);
    for (const listener of mockMoveListeners) {
      listener(
        vote({ phase: "failed", resultName: "STALE_VERSION" }),
        "in_block",
        true
      );
    }
    await settle();
    expect(keptCount()).toBe(0);
    again();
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

  it("keeps a final vote's block, so a head read at or above it holds the vote", async () => {
    const stop = startVoteOverlay(client, VIEWER);
    finalize({ height: 105 });
    await settle();
    expect(JSON.parse(localStorage.getItem(KEPT_KEY) ?? "[]")).toMatchObject([
      { dropId: "d1", amount: 5, height: 105 },
    ]);
    expect(viewerVoteAt("d1", 110)).toEqual({ amount: 5, included: true });
    expect(viewerVoteAt("d1", 104)).toEqual({ amount: 5, included: false });
    stop();
  });

  it("takes a vote kept without a block as not held by a head read, and keeps none whose block isn't a number", async () => {
    const kept = (extra: object) => ({
      txId: `0x${"7e".repeat(32)}`,
      dropId: "d1",
      amount: 5,
      seenAt: 1_000,
      until: Date.now() + 60_000,
      wallet: VIEWER,
      ...extra,
    });
    // Kept by a build from before votes kept their block.
    localStorage.setItem(KEPT_KEY, JSON.stringify([kept({})]));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(viewerVoteAt("d1", 110)).toEqual({ amount: 5, included: false });
    stop();
    localStorage.setItem(KEPT_KEY, JSON.stringify([kept({ height: "105" })]));
    const again = startVoteOverlay(client, VIEWER);
    await settle();
    expect(viewerVoteAt("d1", 110)).toBeNull();
    again();
  });

  it("doesn't take the head reader's copies for a list 6529.io sent", async () => {
    // A drop made on the chain, listed under its chain id, and a head read
    // at block 110 that holds the viewer's final vote of 5 in block 105.
    const native = `0x${"ab".repeat(32)}`;
    const decision = `0x${"d1".repeat(32)}` as Hex;
    const nativeKey = [QueryKey.DROP, { drop_id: native }];
    const indexedNative = () => ({ ...indexed(), id: native });
    (chainGatewayGet as jest.Mock).mockResolvedValue({
      data: {
        decisionId: decision,
        timeLock: 0,
        rows: [
          {
            entryId: native,
            legacyId: null,
            rank: 1,
            score: "12",
            total: "12",
            lastIncrease: { height: 105 },
          },
        ],
      },
      read: { height: 110, finalizedHeight: 100, root: "0xaa" },
    });
    client.setQueryData(nativeKey, indexedNative());
    // The head reader watches the cache first, as on a page where the
    // viewer's wallet connects after the wave is on screen.
    const stopHead = followDecisionHead(decision, {
      client,
      waveId: "w1",
      ranks: false,
    });
    await settle();
    const stop = startVoteOverlay(client, VIEWER);
    finalize({ scope: native, height: 105 });
    await settle();
    expect(
      client.getQueryData<ApiDrop>(nativeKey)?.context_profile_context?.rating
    ).toBe(5);
    // 6529.io sends the drop again, its index not past the vote yet: the
    // old vote of 3. The head reader puts its figures, the vote of 5
    // among them, on that copy before the overlay runs.
    await client.fetchQuery({
      queryKey: nativeKey,
      queryFn: async () => indexedNative(),
      staleTime: 0,
    });
    await settle();
    // The overlay reads what 6529.io sent, not the head's copy: the vote
    // stays kept and shown.
    expect(
      (
        JSON.parse(localStorage.getItem(KEPT_KEY) ?? "[]") as {
          dropId: string;
        }[]
      ).map((vote) => vote.dropId)
    ).toEqual([native]);
    expect(
      client.getQueryData<ApiDrop>(nativeKey)?.context_profile_context?.rating
    ).toBe(5);
    stop();
    stopHead();
  });
});
