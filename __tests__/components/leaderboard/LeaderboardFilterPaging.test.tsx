import { fireEvent, render, screen } from "@testing-library/react";
import { Collector, Content } from "@/components/leaderboard/Leaderboard";
import LeaderboardCardsCollected from "@/components/leaderboard/LeaderboardCardsCollected";
import LeaderboardInteractions from "@/components/leaderboard/LeaderboardInteractions";
import { useFetchLeaderboard } from "@/components/leaderboard/leaderboard_helpers";
import { ApiConsolidatedTdhView } from "@/generated/models/ApiConsolidatedTdhView";
import { SortDirection } from "@/entities/ISort";

jest.mock("@/components/leaderboard/leaderboard_helpers", () => ({
  ...jest.requireActual("@/components/leaderboard/leaderboard_helpers"),
  useFetchLeaderboard: jest.fn(),
}));

jest.mock("@/components/leaderboard/LeaderboardDownload", () => ({
  __esModule: true,
  default: ({ setPage }: { setPage: (page: number) => void }) => (
    <button type="button" onClick={() => setPage(2)}>
      Page 2
    </button>
  ),
}));

jest.mock("@/components/leaderboard/LeaderboardSort", () => ({
  __esModule: true,
  default: ({
    sort_option,
    setSort,
  }: {
    sort_option: string;
    setSort: (sort: { sort: string; sort_direction: string }) => void;
  }) => (
    <button
      type="button"
      onClick={() => setSort({ sort: sort_option, sort_direction: "ASC" })}
    >
      Ascending
    </button>
  ),
}));

const base = {
  block: 1,
  content: Content.ALL,
  collector: Collector.ALL,
  selectedSeason: 0,
  searchWallets: ["first"],
  seasons: [],
  isLoading: true,
  setIsLoading: jest.fn(),
};

describe.each(["cards", "interactions"])("%s leaderboard", (view) => {
  const table = (props: typeof base) =>
    view === "cards" ? (
      <LeaderboardCardsCollected
        {...props}
        tdhView={ApiConsolidatedTdhView.Boosted}
      />
    ) : (
      <LeaderboardInteractions {...props} />
    );

  it.each([
    { filter: "identity", changes: { searchWallets: ["second"] } },
    { filter: "clear search", changes: { searchWallets: [] } },
    { filter: "collectors", changes: { collector: Collector.GENESIS } },
    { filter: "collection", changes: { content: Content.MEMES } },
    { filter: "season", changes: { selectedSeason: 2 } },
  ])("requests page one immediately after changing $filter", ({ changes }) => {
    const fetch = jest.mocked(useFetchLeaderboard);
    fetch.mockReturnValue({
      leaderboard: [],
      totalResults: 55,
      myFetchUrl: "",
    });
    const { rerender } = render(table(base));
    fireEvent.click(screen.getAllByRole("button", { name: "Ascending" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Page 2" }));
    rerender(table({ ...base, searchWallets: [...base.searchWallets] }));
    const previous = fetch.mock.calls.at(-1)!;
    expect(previous[1]).toBe(2);
    expect(previous[2].sort_direction).toBe(SortDirection.ASC);

    fetch.mockClear();
    rerender(table({ ...base, ...changes }));
    expect(fetch).toHaveBeenCalled();
    for (const [, page, sort, query] of fetch.mock.calls) {
      expect(query).toMatchObject(changes);
      expect(page).toBe(1);
      expect(sort).toEqual(previous[2]);
    }
  });
});
