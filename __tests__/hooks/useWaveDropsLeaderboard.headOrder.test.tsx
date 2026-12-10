import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import {
  useWaveDropsLeaderboard,
  WaveDropsLeaderboardSort,
} from "@/hooks/useWaveDropsLeaderboard";
import { applyHeadFigures } from "@/lib/chain-waves/headCache";
import { setHeadRankedWaves } from "@/lib/chain-waves/headMarks";
import type { HeadFigures } from "@/lib/chain-waves/headRead";
import { forgetWaveMoves, rememberWaveMove } from "@/lib/waves-move/scope";
import { fetchWaveLeaderboardV2 } from "@/services/api/wave-drops-v2-api";

jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchWaveLeaderboardV2: jest.fn(),
}));
jest.mock("@/helpers/waves/wave-drops.helpers", () => ({
  generateUniqueKeys: (drops: unknown[]) => drops,
  mapToExtendedDrops: (pages: { drops: unknown[] }[]) =>
    pages.flatMap((page) => page.drops),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followedInBlock: () => [],
  subscribeInBlockChanges: () => () => undefined,
  subscribeInBlock: () => () => undefined,
}));

const WAVE = "wave-1";
const fetchPage = fetchWaveLeaderboardV2 as jest.Mock;

const drop = (id: string, rank: number) =>
  ({
    id,
    rank,
    rating: 10,
    realtime_rating: 10,
    rating_prediction: 10,
    raters_count: 1,
    context_profile_context: null,
  }) as unknown as ApiDrop;

const figure = (rank: number): HeadFigures => ({
  rank,
  score: 10,
  total: 10,
  inBlock: false,
  height: 110,
  weighted: false,
});

describe("a moved wave's leaderboard at the head, through the list's own query", () => {
  let client: QueryClient;
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    forgetWaveMoves();
    fetchPage.mockImplementation(
      ({ params }: { params: Record<string, string> }) => {
        const page = Number(params["page"] ?? "1");
        return Promise.resolve({
          wave: { id: WAVE },
          drops:
            page === 1
              ? [drop("a", 1), drop("b", 2)]
              : [drop("c", 3), drop("d", 4)],
          count: 4,
          page,
          next: page === 1,
        });
      }
    );
  });

  afterEach(() => {
    forgetWaveMoves();
    act(() => setHeadRankedWaves(new Set()));
  });

  const loadTwoPages = async (
    sort: WaveDropsLeaderboardSort = WaveDropsLeaderboardSort.RANK
  ) => {
    const hook = renderHook(
      () =>
        useWaveDropsLeaderboard({
          waveId: WAVE,
          pageSize: 2,
          sort,
          maxPages: 10,
        }),
      { wrapper }
    );
    await waitFor(() => expect(hook.result.current.drops).toHaveLength(2));
    await act(async () => {
      await hook.result.current.fetchNextPage();
    });
    await waitFor(() => expect(hook.result.current.drops).toHaveLength(4));
    return hook;
  };

  // "c" rose to first; "a" fell to last, so page 1 swaps its two drops.
  const head = new Map([
    ["c", figure(1)],
    ["b", figure(2)],
    ["d", figure(3)],
    ["a", figure(4)],
  ]);

  const cachedPages = () => {
    const queries = client.getQueriesData<{
      pages: { drops: ApiDrop[] }[];
    }>({ queryKey: [QueryKey.DROPS_LEADERBOARD, { waveId: WAVE }] });
    expect(queries).toHaveLength(1);
    const data = queries[0]?.[1];
    return data?.pages.map((page) => page.drops.map((one) => one.id));
  };

  const ids = (drops: readonly { readonly id: string }[]) =>
    drops.map((one) => one.id);

  it("orders the loaded pages as one in the view, and moves no drop between cached pages", async () => {
    act(() => setHeadRankedWaves(new Set([WAVE])));
    const { result } = await loadTwoPages();
    // The list's own query key (page window, price fields and all) is the
    // one written, and in rank order: page 1's two drops swap.
    expect(applyHeadFigures(client, head, new Set([WAVE]))).toBe(1);
    expect(cachedPages()).toEqual([
      ["b", "a"],
      ["c", "d"],
    ]);
    await waitFor(() =>
      expect(ids(result.current.drops)).toEqual(["c", "b", "d", "a"])
    );
    // Each page's own drops, as the rows' page counts read them.
    expect(result.current.pageMetadata).toEqual([
      { page: 1, dropIds: ["b", "a"] },
      { page: 2, dropIds: ["c", "d"] },
    ]);
  });

  it("keeps the index's order for a moved wave with more than one open decision", async () => {
    // The wave moved, but the head reader orders no list for it: its two
    // open decisions' ranks can't be put in one order.
    rememberWaveMove(WAVE, true);
    const { result } = await loadTwoPages();
    applyHeadFigures(client, head, new Set());
    await waitFor(() =>
      expect(result.current.drops.map((one) => one.rank)).toEqual([4, 2, 1, 3])
    );
    expect(ids(result.current.drops)).toEqual(["a", "b", "c", "d"]);
    expect(cachedPages()).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });

  it("puts the view in the head's order as soon as the head orders the wave", async () => {
    const { result } = await loadTwoPages();
    applyHeadFigures(client, head, new Set([WAVE]));
    await waitFor(() =>
      expect(ids(result.current.drops)).toEqual(["b", "a", "c", "d"])
    );
    // No new data: the view follows the head's word on the wave.
    act(() => setHeadRankedWaves(new Set([WAVE])));
    expect(ids(result.current.drops)).toEqual(["c", "b", "d", "a"]);
    act(() => setHeadRankedWaves(new Set()));
    expect(ids(result.current.drops)).toEqual(["b", "a", "c", "d"]);
  });

  it("keeps a wave's list in its own order when it isn't sorted by rank", async () => {
    act(() => setHeadRankedWaves(new Set([WAVE])));
    const { result } = await loadTwoPages(WaveDropsLeaderboardSort.CREATED_AT);
    applyHeadFigures(client, head, new Set([WAVE]));
    await waitFor(() =>
      expect(result.current.drops.map((one) => one.rank)).toEqual([4, 2, 1, 3])
    );
    expect(ids(result.current.drops)).toEqual(["a", "b", "c", "d"]);
    expect(cachedPages()).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });
});
