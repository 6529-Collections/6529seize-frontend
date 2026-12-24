import { act, renderHook, waitFor } from "@testing-library/react";
import { Collector, Content } from "@/components/leaderboard/Leaderboard";
import {
  getLeaderboardDownloadFileName,
  useFetchLeaderboard,
} from "@/components/leaderboard/leaderboard_helpers";
import { SortDirection } from "@/entities/ISort";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(() =>
    Promise.resolve({ count: 1, data: [{ cic_score: 1 }], page: 1, next: null })
  ),
}));

const setLoading = jest.fn();
function useResults(searchWallets: string[]) {
  return useFetchLeaderboard(
    "endpoint",
    1,
    { sort: "level", sort_direction: SortDirection.ASC },
    {
      searchWallets,
      content: Content.ALL,
      collector: Collector.ALL,
      selectedSeason: 0,
    },
    setLoading
  );
}

describe("leaderboard helpers", () => {
  it("formats download filename", () => {
    expect(getLeaderboardDownloadFileName("lead", 10, 2)).toBe(
      "lead-10-page2.csv"
    );
    expect(getLeaderboardDownloadFileName("lead", 0, 0)).toBe("lead.csv");
  });

  it("ignores a late result for a previous identity search", async () => {
    let finish!: () => void;
    const first = new Promise((resolve) => {
      finish = () => resolve({ count: 0, data: [] });
    });
    jest.mocked(commonApiFetch).mockReturnValueOnce(first);
    const { result, rerender } = renderHook(useResults, {
      initialProps: ["a"],
    });
    rerender(["b"]);
    await waitFor(() => expect(result.current.totalResults).toBe(1));
    setLoading.mockClear();
    await act(async () => {
      finish();
      await first;
    });
    expect(result.current.totalResults).toBe(1);
    expect(result.current.leaderboard).toHaveLength(1);
    expect(result.current.myFetchUrl).toContain("search=b");
    expect(setLoading).not.toHaveBeenCalled();
  });

  it("lets only the new table finish loading after a focus switch", async () => {
    const oldTable = Promise.withResolvers<unknown>();
    const newTable = Promise.withResolvers<unknown>();
    jest
      .mocked(commonApiFetch)
      .mockReturnValueOnce(oldTable.promise)
      .mockReturnValueOnce(newTable.promise);
    const previous = renderHook(useResults, { initialProps: ["a"] });
    previous.unmount();
    setLoading.mockClear();
    const current = renderHook(useResults, { initialProps: ["a"] });
    expect(setLoading).toHaveBeenLastCalledWith(true);
    await act(async () => {
      oldTable.resolve({ count: 0, data: [] });
      await oldTable.promise;
    });
    expect(setLoading).not.toHaveBeenCalledWith(false);
    await act(async () => {
      newTable.resolve({ count: 1, data: [{ cic_score: 1 }] });
      await newTable.promise;
    });
    expect(current.result.current.totalResults).toBe(1);
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });

  it("fetches data", async () => {
    const { result } = renderHook(useResults, { initialProps: ["a"] });
    await waitFor(() =>
      expect(result.current.myFetchUrl).toBe(
        "https://api.test.6529.io/api/endpoint?page_size=50&page=1&sort=level&sort_direction=ASC&search=a"
      )
    );
  });
});
