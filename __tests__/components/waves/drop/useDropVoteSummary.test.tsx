import { useDropVoteSummary } from "@/components/waves/drop/useDropVoteSummary";
import { useQuery } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";

jest.mock("@tanstack/react-query", () => ({ useQuery: jest.fn() }));
jest.mock("@/hooks/useDebouncedQueryRefetch", () => ({
  useDebouncedQueryRefetch: jest.fn(() => jest.fn()),
}));
jest.mock("@/services/websocket/useWebSocketMessage", () => ({
  useWebSocketMessage: jest.fn(),
}));

let mockViewer: string | null = null;
jest.mock("@/hooks/useProfileQueryViewer", () => ({
  useProfileQueryViewer: () => mockViewer,
  PENDING_PROFILE_QUERY_VIEWER: "pending",
}));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => mockViewer,
}));

const useQueryMock = jest.mocked(useQuery);
const refetch = jest.fn();
const distribution = {
  positive_total: 100,
  negative_total: 0,
  positive_votes: [],
  negative_votes: [],
};

const renderSummary = (enabled = true) =>
  renderHook(() =>
    useDropVoteSummary({ dropId: "drop-1", waveId: "wave-1", enabled })
  );

describe("useDropVoteSummary", () => {
  beforeEach(() => {
    mockViewer = null;
    jest.resetAllMocks();
    refetch.mockResolvedValue(undefined);
  });

  it("distinguishes the first load from unavailable data", () => {
    useQueryMock.mockReturnValue({
      data: undefined,
      isFetching: true,
      refetch,
    } as unknown as ReturnType<typeof useQuery>);

    expect(renderSummary().result.current).toEqual({ status: "loading" });
  });

  it("provides retry when the request fails or omits the optional summary", () => {
    useQueryMock.mockReturnValue({
      data: {},
      isError: true,
      isFetching: false,
      refetch,
    } as unknown as ReturnType<typeof useQuery>);

    const { result } = renderSummary();
    expect(result.current.status).toBe("unavailable");
    act(() => {
      if (result.current.status === "unavailable") {
        result.current.retry();
      }
    });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("preserves the last authorized data only across a same-view transport failure", () => {
    const data = { vote_distribution: distribution };
    const render = (error?: Error) =>
      useQueryMock.mockReturnValue({
        data,
        error,
        isFetchedAfterMount: true,
        isError: !!error,
        isFetching: false,
        refetch,
      } as unknown as ReturnType<typeof useQuery>);
    render();
    const { result, rerender } = renderSummary();
    expect(result.current.status).toBe("ready");
    render(new Error("Network request failed"));
    rerender();
    expect(result.current).toEqual({
      status: "ready",
      voteDistribution: distribution,
      retry: expect.any(Function),
    });
    mockViewer = "proxy";
    rerender();
    expect(result.current.status).toBe("unavailable");
  });

  it("clears a paused read before a connection failure can restore it", () => {
    const data = { vote_distribution: distribution };
    const snapshot = {
      data,
      isFetchedAfterMount: true,
      isFetching: false,
      refetch,
    };
    useQueryMock.mockReturnValue(
      snapshot as unknown as ReturnType<typeof useQuery>
    );
    const { result, rerender } = renderSummary();
    expect(result.current.status).toBe("ready");
    useQueryMock.mockReturnValue({
      ...snapshot,
      fetchStatus: "paused",
    } as unknown as ReturnType<typeof useQuery>);
    rerender();
    expect(result.current.status).toBe("unavailable");
    useQueryMock.mockReturnValue({
      ...snapshot,
      isError: true,
      error: new Error("Network request failed"),
    } as unknown as ReturnType<typeof useQuery>);
    rerender();
    expect(result.current.status).toBe("unavailable");
  });

  it.each([401, 403, 404, 503])(
    "does not revive distribution after HTTP %i",
    (status) => {
      const data = { vote_distribution: distribution };
      const render = (error?: Error) =>
        useQueryMock.mockReturnValue({
          data,
          error,
          isFetchedAfterMount: true,
          isError: !!error,
          isFetching: false,
          refetch,
        } as unknown as ReturnType<typeof useQuery>);
      render();
      const { result, rerender } = renderSummary();
      expect(result.current.status).toBe("ready");
      render(Object.assign(new Error("Unavailable"), { status }));
      rerender();
      expect(result.current.status).toBe("unavailable");
      render(new Error("Network request failed"));
      rerender();
      expect(result.current.status).toBe("unavailable");
    }
  );

  it.each([
    [
      "a malformed distribution",
      {
        vote_distribution: {
          ...distribution,
          positive_votes: [{ vote: -100, voter: { id: "opponent" } }],
        },
      },
    ],
    ["no distribution", {}],
  ])(
    "clears the prior distribution when a refresh returns %s",
    (_label, next) => {
      useQueryMock.mockReturnValue({
        data: { vote_distribution: distribution },
        isFetchedAfterMount: true,
        isFetching: false,
        refetch,
      } as unknown as ReturnType<typeof useQuery>);
      const { result, rerender } = renderSummary();
      expect(result.current.status).toBe("ready");
      useQueryMock.mockReturnValue({
        data: next,
        isFetchedAfterMount: true,
        isFetching: false,
        refetch,
      } as unknown as ReturnType<typeof useQuery>);
      rerender();
      expect(result.current.status).toBe("unavailable");
    }
  );

  it("does not expose cached data for an ineligible drop", () => {
    useQueryMock.mockReturnValue({
      data: { vote_distribution: distribution },
      isFetching: false,
      refetch,
    } as unknown as ReturnType<typeof useQuery>);

    expect(renderSummary(false).result.current).toEqual({
      status: "disabled",
    });
  });
});
