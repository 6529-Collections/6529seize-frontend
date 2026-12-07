import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  followDecisionHead,
  followWaveHead,
} from "@/lib/chain-waves/headBoard";
import {
  applyHeadFigures,
  inRankOrder,
  viewerVoteAt,
} from "@/lib/chain-waves/headCache";
import { isHeadInBlock, isHeadRankedWave } from "@/lib/chain-waves/headMarks";
import {
  dropIdOfRow,
  headFiguresOf,
  readHeadBoard,
  type HeadBoard,
  type HeadFigures,
  type HeadRow,
} from "@/lib/chain-waves/headRead";
import { setVoteStages } from "@/lib/chain-waves/heldWrites";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { legacyObjectId, LegacyObjectKind } from "@/lib/chain-waves/ids";
import { startVoteOverlay } from "@/lib/chain-waves/voteOverlay";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

let mockFollowed: InBlockRecord[] = [];
const mockChangeListeners = new Set<() => void>();
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followedInBlock: () => mockFollowed,
  subscribeInBlockChanges: (listener: () => void) => {
    mockChangeListeners.add(listener);
    return () => mockChangeListeners.delete(listener);
  },
  subscribeInBlock: () => () => undefined,
}));

const get = chainGatewayGet as jest.Mock;

const DECISION: Hex = `0x${"d1".repeat(32)}`;
const WAVE = "wave-1";
const VIEWER = "0xaaaa";
/** An imported drop: its entry's chain id derives from its UUID. */
const UUID = "6f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const IMPORTED_ENTRY = legacyObjectId(UUID, LegacyObjectKind.ENTRY);
/** An entry made on the chain: 6529.io lists it under its chain id. */
const NATIVE: Hex = `0x${"ab".repeat(32)}`;

const row = (extra: Partial<HeadRow> = {}): HeadRow => ({
  entryId: IMPORTED_ENTRY,
  legacyId: UUID,
  rank: 1,
  score: "20",
  total: "20",
  lastIncrease: { height: 90 },
  ...extra,
});

const board = (
  rows: readonly HeadRow[],
  extra: Partial<HeadBoard> = {}
): HeadBoard => ({
  rows,
  height: 110,
  finalizedHeight: 100,
  root: null,
  weighted: false,
  ...extra,
});

const figure = (extra: Partial<HeadFigures> = {}): HeadFigures => ({
  rank: 1,
  score: 20,
  total: 20,
  inBlock: false,
  height: 110,
  weighted: false,
  ...extra,
});

/** A drop as 6529.io's index has it: the viewer's old vote of 3. */
const indexed = (id: string = UUID, extra: object = {}): ApiDrop =>
  ({
    id,
    rank: 2,
    rating: 10,
    realtime_rating: 10,
    rating_prediction: 10,
    raters_count: 2,
    context_profile_context: { rating: 3, min_rating: 0, max_rating: 50 },
    ...extra,
  }) as unknown as ApiDrop;

const DROP_KEY = [QueryKey.DROP, { drop_id: UUID }];
const LIST_KEY = [QueryKey.DROPS, { waveId: WAVE }];
const boardKey = (sort: string, waveId: string = WAVE) => [
  QueryKey.DROPS_LEADERBOARD,
  { waveId, page_size: 2, sort },
];

const noVote = () => null;

const answer = (
  rows: readonly object[],
  extra: object = {},
  read: object = {}
) => ({
  data: {
    by: "time_weighted_score",
    count: rows.length,
    decisionId: DECISION,
    rows,
    timeLock: 0,
    ...extra,
  },
  read: {
    at: "head",
    headHeight: 110,
    height: 110,
    finalizedHeight: 100,
    ...read,
  },
});

const gatewayRow = (extra: object = {}) => ({
  author: `0x${"0a".repeat(32)}`,
  createdMs: 1,
  entryId: IMPORTED_ENTRY,
  lastIncrease: { height: 105, index: 0, time: 1 },
  legacyId: UUID,
  rank: 1,
  score: "20",
  total: "20",
  ...extra,
});

describe("the head leaderboard's rows as 6529.io's drops", () => {
  it("names an imported drop by its legacy id, when its entry id derives from it", () => {
    expect(dropIdOfRow(row())).toBe(UUID);
    expect(dropIdOfRow(row({ legacyId: UUID.toUpperCase() }))).toBe(UUID);
  });

  it("names a drop made on the chain by its chain id", () => {
    expect(dropIdOfRow(row({ entryId: NATIVE, legacyId: null }))).toBe(NATIVE);
  });

  it("takes no row whose legacy id doesn't derive its entry id", () => {
    expect(dropIdOfRow(row({ entryId: NATIVE }))).toBeNull();
    expect(dropIdOfRow(row({ legacyId: "not-a-uuid" }))).toBeNull();
  });

  it("gives each drop its rank, score and total, and its stage", () => {
    const figures = headFiguresOf(
      board([
        row({ lastIncrease: { height: 105 } }),
        row({
          entryId: NATIVE,
          legacyId: null,
          rank: 2,
          score: "7",
          total: "9",
          lastIncrease: { height: 100 },
        }),
        row({ entryId: NATIVE, rank: 3 }),
      ])
    );
    expect([...figures.keys()]).toEqual([UUID, NATIVE]);
    // Its total last rose in block 105, above the final 100.
    expect(figures.get(UUID)).toEqual(figure({ inBlock: true }));
    expect(figures.get(NATIVE)).toEqual(
      figure({ rank: 2, score: 7, total: 9 })
    );
  });

  it("reads the decision's leaderboard at the head with its heights", async () => {
    get.mockResolvedValueOnce(answer([gatewayRow(), { entryId: "bad" }]));
    await expect(readHeadBoard(DECISION)).resolves.toEqual({
      rows: [row({ lastIncrease: { height: 105 } })],
      height: 110,
      finalizedHeight: 100,
      root: null,
      weighted: false,
    });
    expect(get).toHaveBeenCalledWith(`/v1/decisions/${DECISION}/leaderboard`, {
      signal: undefined,
      query: { at: "head", limit: 500 },
      bare: true,
    });
  });

  it("takes no answer that names another decision or no heights", async () => {
    get.mockResolvedValueOnce(answer([gatewayRow()], { decisionId: NATIVE }));
    await expect(readHeadBoard(DECISION)).resolves.toBeNull();
    get.mockResolvedValueOnce({ data: answer([]).data });
    await expect(readHeadBoard(DECISION)).resolves.toBeNull();
  });

  it("takes a board with a time lock, or none said, as weighted", async () => {
    get.mockResolvedValueOnce(answer([], { timeLock: 3_600_000 }));
    await expect(readHeadBoard(DECISION)).resolves.toMatchObject({
      weighted: true,
    });
    get.mockResolvedValueOnce(answer([], { timeLock: undefined }));
    await expect(readHeadBoard(DECISION)).resolves.toMatchObject({
      weighted: true,
    });
  });
});

describe("the head's figures over the cached drops", () => {
  let client: QueryClient;

  beforeEach(() => {
    client = new QueryClient();
  });

  it("puts them on every cached copy, each from its own fields", () => {
    const older = indexed(UUID, { reactions: ["older"] });
    const newer = indexed(UUID, {
      rating: 15,
      realtime_rating: 15,
      reactions: ["newer"],
    });
    const other = indexed("other-drop");
    client.setQueryData(LIST_KEY, { pages: [{ drops: [older, other] }] });
    client.setQueryData(DROP_KEY, newer);
    expect(
      applyHeadFigures(client, new Map([[UUID, figure()]]), new Set(), noVote)
    ).toBe(2);
    const list = client.getQueryData<{ pages: { drops: ApiDrop[] }[] }>(
      LIST_KEY
    );
    expect(list?.pages[0]?.drops[0]).toMatchObject({
      rank: 1,
      rating: 20,
      realtime_rating: 20,
      reactions: ["older"],
    });
    // A drop the head doesn't name is the same object.
    expect(list?.pages[0]?.drops[1]).toBe(other);
    expect(client.getQueryData(DROP_KEY)).toMatchObject({
      rating: 20,
      reactions: ["newer"],
    });
    // Already there: nothing is written again.
    expect(
      applyHeadFigures(client, new Map([[UUID, figure()]]), new Set(), noVote)
    ).toBe(0);
  });

  it("adds no drop for a row 6529.io doesn't list yet; the drops keep their head rank", () => {
    client.setQueryData(boardKey("RANK"), {
      pages: [{ page: 1, drops: [indexed()] }],
    });
    const figures = headFiguresOf(
      board([
        row({ entryId: NATIVE, legacyId: null, rank: 1, score: "50" }),
        row({ rank: 2 }),
      ])
    );
    applyHeadFigures(client, figures, new Set([WAVE]), noVote);
    const pages = client.getQueryData<{
      pages: { drops: ApiDrop[] }[];
    }>(boardKey("RANK"))?.pages;
    expect(pages?.[0]?.drops.map((drop) => [drop.id, drop.rank])).toEqual([
      [UUID, 2],
    ]);
  });

  it("projects the score without a time lock, and keeps the projection with one", () => {
    client.setQueryData(DROP_KEY, indexed(UUID, { rating_prediction: 40 }));
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ weighted: true, score: 18, total: 20 })]]),
      new Set(),
      noVote
    );
    expect(client.getQueryData(DROP_KEY)).toMatchObject({
      rating: 18,
      realtime_rating: 20,
      rating_prediction: 40,
    });
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ score: 25, total: 25 })]]),
      new Set(),
      noVote
    );
    expect(client.getQueryData(DROP_KEY)).toMatchObject({
      rating: 25,
      rating_prediction: 25,
    });
  });

  it("orders each of the wave's cached rank pages on its own, moving no drop between pages", () => {
    const drop = (id: string, rank: number) => indexed(id, { rank });
    client.setQueryData(boardKey("RANK"), {
      pages: [
        { page: 1, drops: [drop("a", 1), drop("b", 2)] },
        { page: 2, drops: [drop("c", 3), drop("d", 4)] },
      ],
      pageParams: [null, 2],
    });
    client.setQueryData(boardKey("CREATED_AT"), {
      pages: [{ page: 1, drops: [drop("a", 1), drop("c", 3)] }],
    });
    client.setQueryData(boardKey("RANK", "other-wave"), {
      pages: [{ page: 1, drops: [drop("a", 1), drop("c", 3)] }],
    });
    // "c" rose to first; "a" fell to third.
    const figures = new Map([
      ["c", figure({ rank: 1 })],
      ["a", figure({ rank: 3 })],
      ["b", figure({ rank: 2 })],
    ]);
    applyHeadFigures(client, figures, new Set([WAVE]), noVote);
    const order = (key: readonly unknown[]) =>
      client
        .getQueryData<{ pages: { drops: ApiDrop[] }[] }>(key)
        ?.pages.map((page) => page.drops.map((one) => one.id));
    // Each page keeps its drops: paging on can drop a page from the window,
    // and a drop moved into it would be lost with it. The view orders the
    // loaded pages as one (hooks/useWaveDropsLeaderboard.ts).
    expect(order(boardKey("RANK"))).toEqual([
      ["b", "a"],
      ["c", "d"],
    ]);
    expect(
      client.getQueryData<{ pageParams: unknown[] }>(boardKey("RANK"))
        ?.pageParams
    ).toEqual([null, 2]);
    // Another order, and another wave's list, keep theirs.
    expect(order(boardKey("CREATED_AT"))).toEqual([["a", "c"]]);
    expect(order(boardKey("RANK", "other-wave"))).toEqual([["a", "c"]]);
  });

  it("orders a page with no rank last, keeping the order of the rest", () => {
    const drop = (id: string, rank: number | null) => indexed(id, { rank });
    const data = {
      pages: [
        { page: 1, drops: [drop("b", 2), drop("n", null), drop("a", 1)] },
        { page: 2, drops: [drop("d", 4), drop("c", 0.5)] },
      ],
    };
    expect(
      (inRankOrder(data) as { pages: { drops: ApiDrop[] }[] }).pages.map(
        (page) => page.drops.map((one) => one.id)
      )
    ).toEqual([
      ["a", "b", "n"],
      ["c", "d"],
    ]);
  });

  it("leaves a list already in order as it is", () => {
    const data = {
      pages: [
        { drops: [indexed("a", { rank: 1 }), indexed("b", { rank: null })] },
      ],
    };
    expect(inRankOrder(data)).toBe(data);
  });
});

describe("the viewer's own vote, counted once", () => {
  let client: QueryClient;

  // The query cache tells its listeners on the real clock, as in a page.
  const settle = () =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, 20);
    });

  const vote = (extra: Partial<InBlockRecord> = {}): InBlockRecord => ({
    txId: `0x${"7e".repeat(32)}` as Hex,
    primaryType: "VoteSet",
    expiresAt: 2_000,
    height: 105,
    block: null,
    phase: "in_block",
    resultName: null,
    scope: UUID,
    amount: 5,
    wallet: VIEWER,
    seenAt: 1_000,
    misses: 0,
    lapses: 0,
    ...extra,
  });

  const shown = () => client.getQueryData<ApiDrop>(DROP_KEY);

  beforeEach(() => {
    client = new QueryClient();
    client.setQueryData(DROP_KEY, indexed());
    mockFollowed = [];
    mockChangeListeners.clear();
  });

  afterEach(() => {
    setVoteStages(new Map());
  });

  it("shows the head's total with the viewer's vote in a block, in either order with the vote overlay", async () => {
    // The viewer moved a vote of 3 to 5 in block 105; others added 7 since
    // the index's 10: the head counts 10 - 3 + 5 + 7 = 19.
    mockFollowed = [vote()];
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toMatchObject({
      rating: 12,
      context_profile_context: { rating: 5 },
    });
    const head = new Map([[UUID, figure({ score: 19, total: 19 })]]);

    applyHeadFigures(client, head, new Set());
    await settle();
    expect(shown()).toMatchObject({
      rating: 19,
      realtime_rating: 19,
      raters_count: 2,
      context_profile_context: { rating: 5 },
    });

    // The index's copy comes back before it has the vote: the head's
    // figures first, then the overlay ...
    client.setQueryData(DROP_KEY, indexed());
    applyHeadFigures(client, head, new Set());
    await settle();
    expect(shown()).toMatchObject({
      rating: 19,
      realtime_rating: 19,
      context_profile_context: { rating: 5 },
    });

    // ... or the overlay first, then the head's figures.
    client.setQueryData(DROP_KEY, indexed());
    await settle();
    applyHeadFigures(client, head, new Set());
    await settle();
    expect(shown()).toMatchObject({
      rating: 19,
      realtime_rating: 19,
      context_profile_context: { rating: 5 },
    });
    stop();
  });

  it("counts a final vote the overlay still keeps once", async () => {
    setVoteStages(
      new Map([[UUID, { stage: "final", amount: 5, height: 105 }]])
    );
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ score: 19, total: 19 })]]),
      new Set()
    );
    expect(shown()).toMatchObject({
      rating: 19,
      raters_count: 2,
      context_profile_context: { rating: 5 },
    });
  });

  it("leaves the overlay's figures while the head doesn't hold the vote yet", async () => {
    // Waiting for a block: the head's 14 doesn't count it.
    mockFollowed = [vote({ phase: "waiting", height: 0 })];
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ score: 14, total: 14 })]]),
      new Set()
    );
    await settle();
    expect(shown()).toMatchObject({
      rating: 12,
      context_profile_context: { rating: 5 },
    });
    stop();
  });

  it("comes right when a head read lands before the vote overlay's first run", async () => {
    mockFollowed = [vote()];
    get.mockResolvedValue(answer([gatewayRow({ score: "19", total: "19" })]));
    const stopHead = followDecisionHead(DECISION, {
      client,
      waveId: WAVE,
      ranks: false,
    });
    await settle();
    // No overlay yet: the head's figures, with the index's vote of 3.
    expect(shown()).toMatchObject({
      realtime_rating: 19,
      context_profile_context: { rating: 3 },
    });
    const stopOverlay = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toMatchObject({
      realtime_rating: 19,
      context_profile_context: { rating: 5 },
    });
    stopOverlay();
    stopHead();
  });

  it("tells whether a head read holds the viewer's vote, by its block", () => {
    expect(viewerVoteAt(UUID, 110)).toBeNull();
    setVoteStages(new Map([[UUID, { stage: "waiting", amount: 5 }]]));
    expect(viewerVoteAt(UUID, 110)).toEqual({ amount: 5, included: false });
    setVoteStages(
      new Map([[UUID, { stage: "in_block", amount: 5, height: 105 }]])
    );
    expect(viewerVoteAt(UUID, 110)).toEqual({ amount: 5, included: true });
    // Read at 104, before the vote's block.
    expect(viewerVoteAt(UUID, 104)).toEqual({ amount: 5, included: false });
    setVoteStages(
      new Map([[UUID, { stage: "final", amount: 5, height: 105 }]])
    );
    expect(viewerVoteAt(UUID, 110)).toEqual({ amount: 5, included: true });
    expect(viewerVoteAt(UUID, 104)).toEqual({ amount: 5, included: false });
    // A stage without a block isn't taken as held.
    setVoteStages(new Map([[UUID, { stage: "in_block", amount: 5 }]]));
    expect(viewerVoteAt(UUID, 110)).toEqual({ amount: 5, included: false });
  });

  it("goes by the viewer's newest vote: 5, then 3, then 5 again, none final", async () => {
    // The index has the viewer's final vote of 1 in its total of 10. The
    // viewer then voted 5 (block 100), 3 (block 106) and 5 (block 108);
    // another wallet in this browser voted 5 in block 100 after them all.
    mockFollowed = [
      vote({
        txId: `0x${"01".repeat(32)}` as Hex,
        amount: 5,
        height: 100,
        seenAt: 1_000,
      }),
      vote({
        txId: `0x${"02".repeat(32)}` as Hex,
        amount: 3,
        height: 106,
        seenAt: 2_000,
      }),
      vote({
        txId: `0x${"03".repeat(32)}` as Hex,
        amount: 5,
        height: 108,
        seenAt: 3_000,
      }),
      vote({
        txId: `0x${"04".repeat(32)}` as Hex,
        amount: 5,
        height: 100,
        seenAt: 4_000,
        wallet: "0xbbbb",
      }),
    ];
    client.setQueryData(
      DROP_KEY,
      indexed(UUID, {
        context_profile_context: { rating: 1, min_rating: 0, max_rating: 50 },
      })
    );
    const stop = startVoteOverlay(client, VIEWER);
    await settle();
    expect(shown()).toMatchObject({
      realtime_rating: 14,
      context_profile_context: { rating: 5 },
    });
    // A read at 107 counts the viewer's 3: it doesn't hold the newest 5.
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ score: 12, total: 12, height: 107 })]]),
      new Set()
    );
    await settle();
    expect(shown()).toMatchObject({
      realtime_rating: 14,
      context_profile_context: { rating: 5 },
    });
    // A read at 108 holds it.
    applyHeadFigures(
      client,
      new Map([[UUID, figure({ score: 15, total: 15, height: 108 })]]),
      new Set()
    );
    await settle();
    expect(shown()).toMatchObject({
      realtime_rating: 15,
      context_profile_context: { rating: 5 },
    });
    stop();
  });
});

describe("following a decision at the head", () => {
  let client: QueryClient;
  let visibility: DocumentVisibilityState;
  const stops: (() => void)[] = [];

  const follow = (waveId: string = WAVE) => {
    const stop = followDecisionHead(DECISION, { client, waveId, ranks: true });
    stops.push(stop);
    return stop;
  };

  const setVisibility = (next: DocumentVisibilityState) => {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  };

  const leaderboardReads = () =>
    get.mock.calls.filter(([path]) => String(path).endsWith("/leaderboard"))
      .length;

  const shownTotal = () =>
    client.getQueryData<ApiDrop>(DROP_KEY)?.realtime_rating;

  beforeEach(() => {
    jest.useFakeTimers();
    get.mockReset();
    visibility = "visible";
    jest
      .spyOn(document, "visibilityState", "get")
      .mockImplementation(() => visibility);
    client = new QueryClient();
    client.setQueryData(DROP_KEY, indexed());
  });

  afterEach(() => {
    for (const stop of stops.splice(0)) {
      stop();
    }
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("reads once per 15 seconds for every view that shows the decision", async () => {
    get.mockResolvedValue(answer([gatewayRow({ total: "20" })]));
    follow();
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(leaderboardReads()).toBe(1);
    expect(shownTotal()).toBe(20);
    await jest.advanceTimersByTimeAsync(14_000);
    expect(leaderboardReads()).toBe(1);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(leaderboardReads()).toBe(2);
  });

  it("stops while the page is hidden and reads again when it shows", async () => {
    get.mockResolvedValue(answer([gatewayRow()]));
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(leaderboardReads()).toBe(1);
    setVisibility("hidden");
    await jest.advanceTimersByTimeAsync(60_000);
    expect(leaderboardReads()).toBe(1);
    setVisibility("visible");
    await jest.advanceTimersByTimeAsync(0);
    expect(leaderboardReads()).toBe(2);
  });

  it("tells the lists a wave takes the head's order only while its one open decision is read", async () => {
    get.mockResolvedValue(answer([gatewayRow()]));
    const stop = follow();
    // No read yet: nothing to order by.
    expect(isHeadRankedWave(WAVE)).toBe(false);
    await jest.advanceTimersByTimeAsync(0);
    expect(isHeadRankedWave(WAVE)).toBe(true);
    // A wave with more than one open decision isn't ordered by any.
    stops.push(
      followDecisionHead(DECISION, { client, waveId: "wave-2", ranks: false })
    );
    expect(isHeadRankedWave("wave-2")).toBe(false);
    // The ordering view goes; the decision is still read for the other.
    stop();
    expect(isHeadRankedWave(WAVE)).toBe(false);
  });

  it("stops when the last view goes", async () => {
    get.mockResolvedValue(answer([gatewayRow()]));
    const first = follow();
    const second = follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(isHeadInBlock(UUID)).toBe(true);
    first();
    await jest.advanceTimersByTimeAsync(15_000);
    expect(leaderboardReads()).toBe(2);
    second();
    await jest.advanceTimersByTimeAsync(60_000);
    expect(leaderboardReads()).toBe(2);
    expect(isHeadInBlock(UUID)).toBe(false);
  });

  it("keeps the figures shown when a read fails, and reads again at the next tick", async () => {
    get.mockResolvedValueOnce(answer([gatewayRow({ total: "20" })]));
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(shownTotal()).toBe(20);
    get.mockRejectedValueOnce(new Error("no answer"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(leaderboardReads()).toBe(2);
    expect(shownTotal()).toBe(20);
    expect(isHeadInBlock(UUID)).toBe(true);
    get.mockResolvedValueOnce(
      answer([gatewayRow({ total: "25" })], {}, { height: 111 })
    );
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(25);
  });

  it("puts the figures back over a list the index refetched", async () => {
    get.mockResolvedValue(answer([gatewayRow({ total: "20" })]));
    follow();
    await jest.advanceTimersByTimeAsync(0);
    client.setQueryData(DROP_KEY, indexed());
    expect(shownTotal()).toBe(10);
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(20);
  });

  it("follows only a wave's open decisions", async () => {
    const chainWave = legacyObjectId(
      "0a0b0c0d-0e0f-4a1b-8c2d-3e4f5a6b7c8d",
      LegacyObjectKind.WAVE
    );
    const ended: Hex = `0x${"e0".repeat(32)}`;
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.endsWith("/decisions")
          ? [
              { decisionId: DECISION, waveId: chainWave, status: "published" },
              { decisionId: ended, waveId: chainWave, status: "ended" },
            ]
          : answer([gatewayRow({ total: "20" })])
      )
    );
    stops.push(
      followWaveHead(client, "0a0b0c0d-0e0f-4a1b-8c2d-3e4f5a6b7c8d", null)
    );
    await jest.advanceTimersByTimeAsync(0);
    const paths = get.mock.calls.map(([path]) => path);
    expect(paths).toEqual([
      `/v1/waves/${chainWave}/decisions`,
      `/v1/decisions/${DECISION}/leaderboard`,
    ]);
    expect(shownTotal()).toBe(20);
  });

  it("ignores a read below the one kept, and takes one at the same height and root as the same read", async () => {
    const at = (height: number, root: string | undefined, total: string) =>
      answer([gatewayRow({ total })], {}, { height, root });
    get.mockResolvedValueOnce(at(110, "0xaa", "20"));
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(shownTotal()).toBe(20);
    // A node behind the last: block 108.
    get.mockResolvedValueOnce(at(108, "0xbb", "15"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(20);
    // The same block and root is the same state: nothing goes on the lists.
    get.mockResolvedValueOnce(at(110, "0xaa", "22"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(20);
    // The same height on another root (the block was replaced) is taken.
    get.mockResolvedValueOnce(at(110, "0xcc", "23"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(23);
    // Without a root, two reads at one height can't be told apart: taken.
    get.mockResolvedValueOnce(at(110, undefined, "24"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(24);
    get.mockResolvedValueOnce(at(110, undefined, "25"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(25);
    get.mockResolvedValueOnce(at(111, "0xdd", "26"));
    await jest.advanceTimersByTimeAsync(15_000);
    expect(shownTotal()).toBe(26);
    expect(leaderboardReads()).toBe(7);
  });

  it("asks for the rows the wave's loaded leaderboard needs", async () => {
    const lastLimit = () =>
      (
        get.mock.calls
          .filter(([path]) => String(path).endsWith("/leaderboard"))
          .at(-1)?.[1] as { query: { limit: number } } | undefined
      )?.query.limit;
    get.mockResolvedValue(answer([gatewayRow()]));
    follow();
    await jest.advanceTimersByTimeAsync(0);
    // Nothing loaded: the fewest rows.
    expect(lastLimit()).toBe(100);
    client.setQueryData(boardKey("RANK"), {
      pages: [
        {
          page: 1,
          drops: Array.from({ length: 200 }, (_, index) =>
            indexed(`loaded-${index}`, { rank: index + 1 })
          ),
        },
      ],
    });
    await jest.advanceTimersByTimeAsync(15_000);
    // 200 loaded and a margin of 50.
    expect(lastLimit()).toBe(250);
  });

  it("puts a kept read on the lists as soon as the viewer's vote is in a block it holds", async () => {
    // The viewer's vote of 5 waits for a block: the head's 19 doesn't
    // count it, so the copy stays as the overlay shows it.
    setVoteStages(new Map([[UUID, { stage: "waiting", amount: 5 }]]));
    get.mockResolvedValue(
      answer([gatewayRow({ score: "19", total: "19" })], {}, { root: "0xaa" })
    );
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(shownTotal()).toBe(10);
    // The vote is found in block 105, which the kept read at 110 holds:
    // no new read is needed, and the next one, at the same height and
    // root, wouldn't write.
    setVoteStages(
      new Map([[UUID, { stage: "in_block", amount: 5, height: 105 }]])
    );
    await jest.advanceTimersByTimeAsync(10);
    expect(client.getQueryData<ApiDrop>(DROP_KEY)).toMatchObject({
      realtime_rating: 19,
      context_profile_context: { rating: 5 },
    });
    expect(leaderboardReads()).toBe(1);
    setVoteStages(new Map());
  });

  it("puts a read back only until finality could have passed it", async () => {
    // Finality two blocks behind: kept for two slots, a minute.
    get.mockResolvedValueOnce(
      answer([gatewayRow({ total: "20" })], {}, { finalizedHeight: 108 })
    );
    follow();
    await jest.advanceTimersByTimeAsync(0);
    expect(isHeadInBlock(UUID)).toBe(false);
    get.mockRejectedValue(new Error("no answer"));
    await jest.advanceTimersByTimeAsync(45_000);
    client.setQueryData(DROP_KEY, indexed());
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(20);
    await jest.advanceTimersByTimeAsync(15_000);
    client.setQueryData(DROP_KEY, indexed());
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(10);
  });

  it("clears the marks once a read is too old to put back", async () => {
    get.mockResolvedValueOnce(
      answer([gatewayRow({ total: "20" })], {}, { finalizedHeight: 104 })
    );
    follow();
    await jest.advanceTimersByTimeAsync(0);
    // The total rose in block 105, above the final 104.
    expect(isHeadInBlock(UUID)).toBe(true);
    get.mockRejectedValue(new Error("no answer"));
    // Six blocks behind: three minutes, then the next failed read.
    await jest.advanceTimersByTimeAsync(195_000);
    expect(isHeadInBlock(UUID)).toBe(false);
  });

  it("removes its cache and page listeners with the last view", async () => {
    const removed = jest.spyOn(document, "removeEventListener");
    get.mockResolvedValue(answer([gatewayRow({ total: "20" })]));
    const stop = follow();
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(removed).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function)
    );
    client.setQueryData(DROP_KEY, indexed());
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(10);
  });

  it("aborts a read in flight when the last view goes, and keeps nothing from it", async () => {
    let answerRead: (value: unknown) => void = () => undefined;
    let signal: AbortSignal | undefined;
    get.mockImplementationOnce(
      (_path: string, options: { signal?: AbortSignal }) => {
        signal = options.signal;
        return new Promise((resolve) => {
          answerRead = resolve;
        });
      }
    );
    const stop = follow();
    await jest.advanceTimersByTimeAsync(0);
    stop();
    expect(signal?.aborted).toBe(true);
    answerRead(answer([gatewayRow({ total: "20" })]));
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(10);
  });

  it("follows a decision that opens later, and orders the list only for a wave's one open decision", async () => {
    const waveUuid = "1a0b0c0d-0e0f-4a1b-8c2d-3e4f5a6b7c8d";
    const chainWave = legacyObjectId(waveUuid, LegacyObjectKind.WAVE);
    const second: Hex = `0x${"d2".repeat(32)}`;
    let open = [DECISION];
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.endsWith("/decisions")
          ? open.map((decisionId) => ({
              decisionId,
              waveId: chainWave,
              status: "published",
            }))
          : answer(
              [
                gatewayRow({ entryId: NATIVE, legacyId: null, rank: 1 }),
                gatewayRow({ rank: 2 }),
              ],
              { decisionId: path.split("/")[3] }
            )
      )
    );
    const listKey = boardKey("RANK", waveUuid);
    const listed = () => ({
      pages: [
        {
          page: 1,
          drops: [indexed(UUID, { rank: 1 }), indexed(NATIVE, { rank: 2 })],
        },
      ],
    });
    client.setQueryData(listKey, listed());
    const order = () =>
      client
        .getQueryData<{ pages: { drops: ApiDrop[] }[] }>(listKey)
        ?.pages[0]?.drops.map((drop) => drop.id);
    stops.push(followWaveHead(client, waveUuid, null));
    await jest.advanceTimersByTimeAsync(0);
    expect(order()).toEqual([NATIVE, UUID]);
    // One open decision: the list takes the head's order.
    expect(isHeadRankedWave(waveUuid)).toBe(true);
    // A second decision opens; the wave's decisions are read again.
    open = [DECISION, second];
    await jest.advanceTimersByTimeAsync(5 * 60 * 1000);
    // The new decision's first read starts as its list comes back.
    await jest.advanceTimersByTimeAsync(10);
    expect(
      get.mock.calls.some(([path]) =>
        String(path).startsWith(`/v1/decisions/${second}/leaderboard`)
      )
    ).toBe(true);
    // Two open decisions: figures, but the list keeps the index's order.
    client.setQueryData(listKey, listed());
    await jest.advanceTimersByTimeAsync(10);
    expect(order()).toEqual([UUID, NATIVE]);
    expect(isHeadRankedWave(waveUuid)).toBe(false);
  });

  it("reads a wave's decisions again after a failed read", async () => {
    const waveUuid = "2a0b0c0d-0e0f-4a1b-8c2d-3e4f5a6b7c8d";
    const chainWave = legacyObjectId(waveUuid, LegacyObjectKind.WAVE);
    get.mockRejectedValueOnce(new Error("no answer"));
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.endsWith("/decisions")
          ? [{ decisionId: DECISION, waveId: chainWave, status: "published" }]
          : answer([gatewayRow({ total: "20" })])
      )
    );
    stops.push(followWaveHead(client, waveUuid, null));
    await jest.advanceTimersByTimeAsync(0);
    expect(shownTotal()).toBe(10);
    await jest.advanceTimersByTimeAsync(15_000);
    // The leaderboard read starts as the decisions come back.
    await jest.advanceTimersByTimeAsync(10);
    expect(shownTotal()).toBe(20);
  });
});
