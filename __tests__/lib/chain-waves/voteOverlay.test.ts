import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { legacyObjectId, LegacyObjectKind } from "@/lib/chain-waves/ids";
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

const mockReadPrincipal = jest.fn();
const mockReadOpenDecisions = jest.fn();
const mockReadDecisionVotes = jest.fn();
jest.mock("@/lib/chain-waves/headVotes", () => ({
  readPrincipal: (...args: unknown[]) => mockReadPrincipal(...args),
  readOpenDecisions: (...args: unknown[]) => mockReadOpenDecisions(...args),
  readDecisionVotes: (...args: unknown[]) => mockReadDecisionVotes(...args),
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
});

describe("the viewer's votes at the head of the 6529 Network", () => {
  /** A wave that moved to the 6529 Network, as a drop's wave says. */
  const MOVED = { id: "w1", stays_on_site: false };
  /** An entry's drop: its entry id derives from its id. */
  const DROP = "6f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
  const OTHER = "7f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
  const CHAT = "8f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
  const ENTRY = legacyObjectId(DROP, LegacyObjectKind.ENTRY);
  const OTHER_ENTRY = legacyObjectId(OTHER, LegacyObjectKind.ENTRY);
  const D1 = `0x${"d1".repeat(32)}`;
  const D2 = `0x${"d2".repeat(32)}`;
  const PRINCIPAL = `0x${"11".repeat(32)}`;
  const HEAD_KEY = [QueryKey.DROP, { drop_id: DROP }];
  const WAVE_LIST_KEY = [QueryKey.DROPS, { waveId: "w1" }];

  /** The drop as 6529.io sends it, with the viewer's vote at `rating`. */
  const entryDrop = (id: string, rating: number, total = 10) => ({
    id,
    drop_type: "PARTICIPATORY",
    wave: MOVED,
    rating: total,
    realtime_rating: total,
    raters_count: 2,
    context_profile_context: { rating, min_rating: 0, max_rating: 50 },
  });
  /** A read of the viewer's votes in a decision. */
  const decisionRead = (
    decisionId: string,
    height: number | null,
    votes: readonly (readonly [string, number, number])[],
    listed = true
  ) => ({
    decisionId,
    height,
    listed,
    votes: new Map(
      votes.map(([entryId, amount, version]) => [entryId, { amount, version }])
    ),
  });
  const shown = (key: readonly unknown[] = HEAD_KEY) =>
    client.getQueryData<ApiDrop>(key)?.context_profile_context?.rating;
  /** 6529.io sends the drop again, its index's vote at `rating`. */
  const fetchHeadDrop = (rating: number, total = 11) =>
    client.fetchQuery({
      queryKey: HEAD_KEY,
      queryFn: async () => entryDrop(DROP, rating, total),
      staleTime: 0,
    });
  const settle = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });
  const followed = (records: InBlockRecord[]) => {
    mockFollowed = records;
    for (const listener of mockChangeListeners) {
      listener();
    }
  };

  let client: QueryClient;
  let now: jest.SpyInstance<number, []>;

  beforeEach(() => {
    // The clock first: a copy cached on the real clock would read as fresh
    // to the mocked one, and a refetch would be skipped.
    now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    client = new QueryClient();
    client.setQueryData(HEAD_KEY, entryDrop(DROP, 3));
    mockFollowed = [];
    mockChangeListeners.clear();
    mockMoveListeners.clear();
    localStorage.clear();
    mockReadPrincipal.mockReset().mockResolvedValue(PRINCIPAL);
    mockReadOpenDecisions.mockReset().mockResolvedValue([D1]);
    mockReadDecisionVotes.mockReset();
  });

  afterEach(() => {
    now.mockRestore();
  });

  it("reads an open wave's entries past its chat drops, in every decision open in it", async () => {
    client.setQueryData(WAVE_LIST_KEY, {
      pages: [
        {
          drops: [
            { ...entryDrop(CHAT, 0), drop_type: "CHAT" },
            entryDrop(OTHER, 1),
          ],
        },
      ],
    });
    mockReadOpenDecisions.mockResolvedValue([D1, D2]);
    mockReadDecisionVotes.mockImplementation(async (decisionId: string) =>
      decisionId === D1
        ? decisionRead(D1, 200, [[ENTRY, 9, 150]])
        : decisionRead(D2, 200, [[OTHER_ENTRY, 4, 160]])
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);
    expect(
      client.getQueryData<{ pages: { drops: ApiDrop[] }[] }>(WAVE_LIST_KEY)
        ?.pages[0]?.drops[1]?.context_profile_context?.rating
    ).toBe(4);
    // One wave: one identity, one decisions lookup, a read per decision.
    expect(mockReadPrincipal).toHaveBeenCalledTimes(1);
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(1);
    expect(mockReadOpenDecisions).toHaveBeenCalledWith(
      "w1",
      expect.any(AbortSignal)
    );
    expect(mockReadDecisionVotes.mock.calls.map(([id]) => id)).toEqual([
      D1,
      D2,
    ]);
    stop();
  });

  it("reads no feed or profile list, and the identity and decisions only once", async () => {
    client.clear();
    client.setQueryData([QueryKey.FEED_ITEMS], [entryDrop(DROP, 3)]);
    client.setQueryData([QueryKey.PROFILE_DROPS], [entryDrop(OTHER, 3)]);
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(mockReadOpenDecisions).not.toHaveBeenCalled();
    stop();

    client.setQueryData(HEAD_KEY, entryDrop(DROP, 3));
    mockReadDecisionVotes.mockResolvedValue(decisionRead(D1, 200, []));
    const again = startVoteOverlay(client, VIEWER);
    await settle();
    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    expect(mockReadPrincipal).toHaveBeenCalledTimes(1);
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(1);
    again();
  });

  it.each([
    ["9", 9],
    ["0, which the chain removes", 0],
  ])(
    "keeps this browser's newer vote of %s over an older head read once the kept vote clears",
    async (_case, amount) => {
      // The index has 2; the head read, 3.
      client.setQueryData(HEAD_KEY, entryDrop(DROP, 2));
      mockReadDecisionVotes.mockResolvedValue(
        decisionRead(D1, 120, [[ENTRY, 3, 100]])
      );
      const stop = startVoteOverlay(client, VIEWER);
      await settle();
      expect(shown()).toBe(3);

      // This browser votes; a block at 300 holds it, then it is final.
      const mine = vote({ scope: DROP, amount, height: 300 });
      followed([mine]);
      await settle();
      expect(shown()).toBe(amount);
      mockFollowed = [];
      for (const listener of mockMoveListeners) {
        listener({ ...mine, phase: "final" }, "in_block", true);
      }
      await settle();

      // 6529.io's list has it: the kept vote clears, and the old head
      // read's 3 doesn't come back.
      await fetchHeadDrop(amount);
      await settle();
      expect(shown()).toBe(amount);
      client.setQueryData(HEAD_KEY, entryDrop(DROP, amount, 12));
      await settle();
      expect(shown()).toBe(amount);
      stop();
    }
  );

  it("shows a vote removed at the head as 0", async () => {
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 120, [[ENTRY, 5, 100]]))
      .mockResolvedValueOnce(decisionRead(D1, 130, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(5);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(shown()).toBe(0);
    stop();
  });

  it("never takes away this browser's own in-block vote for its absence at the head", async () => {
    // This browser's vote of 7 is in a block at 200; a vote of 5 from
    // elsewhere at 250 is newer and shows, then a read no longer holds it.
    mockFollowed = [vote({ scope: DROP, amount: 7, height: 200 })];
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 260, [[ENTRY, 5, 250]]))
      .mockResolvedValueOnce(decisionRead(D1, 270, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(5);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(shown()).toBe(7);
    stop();
  });

  it("doesn't let this browser's vote whose block wasn't kept hide a newer head vote", async () => {
    mockFollowed = [
      vote({ scope: DROP, amount: 7, height: 300, phase: "waiting" }),
    ];
    mockReadDecisionVotes.mockResolvedValueOnce(
      decisionRead(D1, 260, [[ENTRY, 5, 250]])
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(5);
    stop();
  });

  it("leaves out a read from a node behind one already read", async () => {
    // Read 2 is stamped below read 1 but above the vote's block: only the
    // heights check keeps it from removing the 9.
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 200, [[ENTRY, 9, 150]]))
      .mockResolvedValueOnce(decisionRead(D1, 180, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(shown()).toBe(9);
    stop();
  });

  it("leaves out an older vote from a node behind one already read", async () => {
    // Read 2 is stamped below read 1 but above the 9's block, and holds an
    // older vote of 3. A read at or after a vote's block stands over it, so
    // only the heights check, run first, keeps the 9.
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 200, [[ENTRY, 9, 150]]))
      .mockResolvedValueOnce(decisionRead(D1, 180, [[ENTRY, 3, 100]]));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(9);
    stop();
  });

  it("keeps what it showed when a later read fails", async () => {
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 200, [[ENTRY, 9, 190]]))
      .mockRejectedValueOnce(new Error("unreachable"));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(9);
    stop();
  });

  it("tries a failed decisions lookup again on the next read", async () => {
    mockReadOpenDecisions
      .mockRejectedValueOnce(new Error("unreachable"))
      .mockResolvedValueOnce([D1]);
    mockReadDecisionVotes.mockResolvedValue(
      decisionRead(D1, 200, [[ENTRY, 9, 190]])
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(3);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(9);
    stop();
  });

  it("reads a wave again once its window ends, not within it", async () => {
    mockReadDecisionVotes.mockResolvedValue(decisionRead(D1, 200, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + 10_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    stop();
  });

  it("reads once more when its window ends after a list loaded within it", async () => {
    now.mockRestore();
    jest.useFakeTimers({ now: 1_000_000 });
    try {
      mockReadDecisionVotes.mockResolvedValue(decisionRead(D1, 200, []));
      const stop = startVoteOverlay(client, VIEWER);
      await jest.advanceTimersByTimeAsync(50);
      expect(mockReadDecisionVotes).toHaveBeenCalledTimes(1);

      jest.setSystemTime(1_010_000);
      client
        .getQueryCache()
        .find({ queryKey: HEAD_KEY })
        ?.setData(entryDrop(DROP, 3, 11));
      await jest.advanceTimersByTimeAsync(50);
      expect(mockReadDecisionVotes).toHaveBeenCalledTimes(1);

      await jest.advanceTimersByTimeAsync(20_000);
      expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
      stop();
    } finally {
      jest.useRealTimers();
      now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    }
  });

  it("stops reading when the overlay stops, and ignores a late answer", async () => {
    let answer: (read: unknown) => void = () => undefined;
    let signal: AbortSignal | undefined;
    mockReadDecisionVotes.mockImplementation(
      (_decision: string, _principal: string, given: AbortSignal) => {
        signal = given;
        return new Promise((resolve) => {
          answer = resolve;
        });
      }
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(signal?.aborted).toBe(false);
    stop();
    expect(signal?.aborted).toBe(true);
    answer(decisionRead(D1, 200, [[ENTRY, 9, 190]]));
    await settle();
    expect(shown()).toBe(3);
  });

  it("drops a head vote once 6529.io's list shows it, and after ten minutes", async () => {
    mockReadDecisionVotes.mockResolvedValue(
      decisionRead(D1, 200, [[ENTRY, 9, 190]])
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);
    // The list has it: the head vote goes, and a later copy stands.
    await fetchHeadDrop(9);
    await settle();
    client.setQueryData(HEAD_KEY, entryDrop(DROP, 3, 12));
    await settle();
    expect(shown()).toBe(3);
    stop();

    const again = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);
    now.mockReturnValue(1_000_000 + 10 * 60 * 1000);
    client.setQueryData(HEAD_KEY, entryDrop(DROP, 3, 12));
    await settle();
    expect(shown()).toBe(3);
    again();
  });

  it("shows a vote set to 0 elsewhere even after a changed list let its head vote go", async () => {
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 120, [[ENTRY, 3, 100]]))
      .mockResolvedValueOnce(decisionRead(D1, 130, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(3);
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(1);

    // A changed copy (another person's vote) still shows 3; the read it
    // starts no longer holds the vote.
    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3, 14);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(0);
    stop();
  });

  it("shows an older vote again when a later read no longer holds the newer one's block", async () => {
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 305, [[ENTRY, 9, 300]]))
      .mockResolvedValueOnce(decisionRead(D1, 307, [[ENTRY, 3, 100]]));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(4);
    await settle();
    expect(shown()).toBe(3);
    stop();
  });

  it("lets a head vote that matched the list give way to a fresh list with another amount", async () => {
    client.setQueryData(HEAD_KEY, entryDrop(DROP, 5));
    mockReadDecisionVotes.mockResolvedValue(
      decisionRead(D1, 120, [[ENTRY, 5, 100]])
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(5);

    // Within the window, so no read lands before the list is shown.
    now.mockReturnValue(1_000_000 + 10_000);
    await fetchHeadDrop(7);
    await settle();
    expect(shown()).toBe(7);
    stop();
  });

  it("removes nothing on an answer that doesn't list the votes", async () => {
    mockReadDecisionVotes
      .mockResolvedValueOnce(decisionRead(D1, 200, [[ENTRY, 9, 150]]))
      .mockResolvedValueOnce(decisionRead(D1, 210, [], false));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toBe(9);

    now.mockReturnValue(1_000_000 + 31_000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadDecisionVotes).toHaveBeenCalledTimes(2);
    expect(shown()).toBe(9);
    stop();
  });

  it("looks a wave's decisions up again after ten minutes", async () => {
    mockReadDecisionVotes.mockResolvedValue(decisionRead(D1, 200, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + 5 * 60 * 1000);
    await fetchHeadDrop(3);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + 10 * 60 * 1000 + 1);
    await fetchHeadDrop(3, 12);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(2);
    stop();
  });

  it("reads at most two waves at once", async () => {
    client.clear();
    for (const waveId of ["w1", "w2", "w3"]) {
      client.setQueryData(
        [QueryKey.DROPS_LEADERBOARD, { waveId }],
        [
          {
            ...entryDrop(DROP, 3),
            wave: { id: waveId, stays_on_site: false },
          },
        ]
      );
    }
    const lookups: ((open: string[]) => void)[] = [];
    mockReadOpenDecisions.mockImplementation(
      () =>
        new Promise((resolve) => {
          lookups.push(resolve);
        })
    );
    mockReadDecisionVotes.mockResolvedValue(decisionRead(D1, 200, []));
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(2);

    lookups[0]?.([]);
    await settle();
    expect(mockReadOpenDecisions).toHaveBeenCalledTimes(3);
    for (const lookup of lookups) {
      lookup([]);
    }
    stop();
  });

  it("keeps a final vote with the height of the block that set it", async () => {
    const stop = startVoteOverlay(client, VIEWER);
    for (const listener of mockMoveListeners) {
      listener(vote({ phase: "final", height: 321 }), "in_block", true);
    }
    await settle();
    expect(
      JSON.parse(localStorage.getItem("6529.chainWaves.keptVotes.v1") ?? "[]")
    ).toEqual([expect.objectContaining({ height: 321 })]);
    stop();
  });
});
