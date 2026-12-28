import {
  getWaveLeaderboardSortItems,
  normalizeWaveLeaderboardSort,
  WaveleaderboardSort,
} from "@/components/waves/leaderboard/header/WaveleaderboardSort";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { WaveDropsLeaderboardSort } from "@/hooks/useWaveDropsLeaderboard";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const commonDropdownMock = jest.fn((props: any) => (
  <button
    data-testid="sort-dropdown"
    aria-label={`${props.filterLabel}: ${props.activeItem}`}
    onClick={() => props.setSelected(WaveDropsLeaderboardSort.CREATED_AT)}
  >
    {props.showFilterLabel && `${props.filterLabel}: `}
    {props.activeItem}
  </button>
));

jest.mock("@/components/utils/select/dropdown/CommonDropdown", () => ({
  __esModule: true,
  default: (props: any) => commonDropdownMock(props),
}));

describe("WaveleaderboardSort", () => {
  beforeEach(() => {
    commonDropdownMock.mockClear();
  });

  it("renders dropdown sort by default and forwards selection", async () => {
    const onSortChange = jest.fn();
    const user = userEvent.setup();

    render(
      <WaveleaderboardSort
        sort={WaveDropsLeaderboardSort.RANK}
        onSortChange={onSortChange}
      />
    );

    expect(screen.getByTestId("sort-dropdown")).toHaveTextContent("RANK");
    expect(screen.getByTestId("sort-dropdown")).not.toHaveTextContent("Sort:");
    expect(screen.getByTestId("sort-dropdown")).toHaveAccessibleName(
      "Sort: RANK"
    );
    expect(screen.getByTestId("sort-dropdown").parentElement).toHaveClass(
      "tw-min-w-0"
    );

    await user.click(screen.getByTestId("sort-dropdown"));
    expect(onSortChange).toHaveBeenCalledWith(
      WaveDropsLeaderboardSort.CREATED_AT
    );
  });

  it("renders tabs mode and forwards tab clicks", async () => {
    const onSortChange = jest.fn();
    const user = userEvent.setup();

    render(
      <WaveleaderboardSort
        sort={WaveDropsLeaderboardSort.RANK}
        onSortChange={onSortChange}
        mode="tabs"
      />
    );

    expect(
      screen.getByRole("tablist", { name: "Sort options" })
    ).toBeInTheDocument();
    expect(commonDropdownMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("tab", { name: "Newest" }));
    expect(onSortChange).toHaveBeenCalledWith(
      WaveDropsLeaderboardSort.CREATED_AT
    );
  });

  it("passes correct props to CommonDropdown", () => {
    render(
      <WaveleaderboardSort
        sort={WaveDropsLeaderboardSort.TREND}
        onSortChange={jest.fn()}
      />
    );

    expect(commonDropdownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        activeItem: WaveDropsLeaderboardSort.TREND,
        filterLabel: "Sort",
        variant: "compact",
        presentation: "toolbar",
        showFilterLabel: false,
      })
    );

    const items = commonDropdownMock.mock.calls[0]![0].items;
    expect(items).toHaveLength(4);
    expect(items.map((i: any) => i.label)).toEqual([
      "Current Vote",
      "Projected Vote",
      "Hot",
      "Newest",
    ]);
  });

  it("keeps the tab name and sort value aligned when the language changes", async () => {
    const onSortChange = jest.fn();
    const user = userEvent.setup();
    const tabs = (
      <WaveleaderboardSort
        mode="tabs"
        sort={WaveDropsLeaderboardSort.RANK}
        onSortChange={onSortChange}
      />
    );
    const { rerender } = render(
      <RouteLanguageContext.Provider value="en-US">
        {tabs}
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByRole("tab", { name: "Current Vote" })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    rerender(
      <RouteLanguageContext.Provider value="fr-FR">
        {tabs}
      </RouteLanguageContext.Provider>
    );
    expect(
      screen.getByRole("tablist", { name: "Options de tri" })
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Vote actuel" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    const projected = screen.getByRole("tab", { name: "Vote projeté" });
    expect(projected).toHaveTextContent("Vote projeté");
    await user.click(projected);
    expect(onSortChange).toHaveBeenCalledWith(
      WaveDropsLeaderboardSort.RATING_PREDICTION
    );
  });

  it("passes translated options and stable values to the dropdown", () => {
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        <WaveleaderboardSort
          sort={WaveDropsLeaderboardSort.CREATED_AT}
          onSortChange={jest.fn()}
        />
      </RouteLanguageContext.Provider>
    );
    expect(commonDropdownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        filterLabel: "Trier",
        activeItem: WaveDropsLeaderboardSort.CREATED_AT,
        items: expect.arrayContaining([
          expect.objectContaining({
            label: "Plus récents",
            value: WaveDropsLeaderboardSort.CREATED_AT,
          }),
        ]),
      })
    );
  });

  it("uses provided custom sort items", () => {
    const customItems = [
      {
        key: WaveDropsLeaderboardSort.PRICE,
        label: "Price",
        value: WaveDropsLeaderboardSort.PRICE,
      },
    ] as const;

    render(
      <WaveleaderboardSort
        sort={WaveDropsLeaderboardSort.PRICE}
        onSortChange={jest.fn()}
        items={customItems}
      />
    );

    expect(commonDropdownMock).toHaveBeenCalledWith(
      expect.objectContaining({
        activeItem: WaveDropsLeaderboardSort.PRICE,
        items: customItems,
      })
    );
  });

  it("uses realtime vote for approve waves with a time lock", () => {
    const items = getWaveLeaderboardSortItems({
      isApproveWave: true,
      isCurationWave: false,
      timeLockMs: 300_000,
    });

    expect(items.map((i) => i.label)).toEqual([
      "Closest to approval",
      "Votes Given Now",
      "Hot",
      "Newest",
    ]);
    expect(items[1]?.value).toBe(WaveDropsLeaderboardSort.REALTIME_VOTE);
  });

  it("preserves time-lock and price availability for localized approval waves", () => {
    const options = {
      locale: "zh-Hant",
      isApproveWave: true,
      isCurationWave: true,
    } as const;
    const items = getWaveLeaderboardSortItems({ ...options, timeLockMs: 0 });
    expect(items.map(({ value, label }) => [value, label])).toEqual([
      [WaveDropsLeaderboardSort.RANK, "最接近核准"],
      [WaveDropsLeaderboardSort.REALTIME_VOTE, "目前已投的票數"],
      [WaveDropsLeaderboardSort.TREND, "熱門"],
      [WaveDropsLeaderboardSort.CREATED_AT, "最新"],
      [WaveDropsLeaderboardSort.PRICE, "價格"],
    ]);
    const untimed = getWaveLeaderboardSortItems({
      ...options,
      timeLockMs: null,
    });
    expect(untimed.map((item) => item.value)).toEqual([
      WaveDropsLeaderboardSort.RANK,
      WaveDropsLeaderboardSort.TREND,
      WaveDropsLeaderboardSort.CREATED_AT,
      WaveDropsLeaderboardSort.PRICE,
    ]);
  });

  it("normalizes legacy approve projected vote sort to realtime vote", () => {
    expect(
      normalizeWaveLeaderboardSort({
        isApproveWave: true,
        sort: WaveDropsLeaderboardSort.RATING_PREDICTION,
        timeLockMs: 300_000,
      })
    ).toBe(WaveDropsLeaderboardSort.REALTIME_VOTE);
  });

  it("normalizes realtime vote away from non-approve waves", () => {
    expect(
      normalizeWaveLeaderboardSort({
        isApproveWave: false,
        sort: WaveDropsLeaderboardSort.REALTIME_VOTE,
        timeLockMs: 300_000,
      })
    ).toBe(WaveDropsLeaderboardSort.RATING_PREDICTION);
  });
});
