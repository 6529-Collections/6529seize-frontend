import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useWaveActivityLogs } from "@/hooks/useWaveActivityLogs";
import { commonApiFetch } from "@/services/api/common-api";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(() => Promise.resolve([{ id: "1" }, { id: "2" }])),
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

test("batches deep refreshes while retaining scroll offsets and fresh history", async () => {
  jest.useFakeTimers();
  const client = new QueryClient();
  const fetchMock = jest.mocked(commonApiFetch);
  let rows = Array.from({ length: 130 }, (_, id) => ({ id: String(id) }));
  const key = [
    QueryKey.WAVE_LOGS,
    { waveId: "w", limit: 20, dropId: "d", logTypes: "DROP_VOTE_EDIT" },
  ];
  const pageParams = [0, 20, 40, 60, 80];
  client.setQueryData(key, {
    pages: pageParams.map((start) => rows.slice(start, start + 20)),
    pageParams,
  });
  fetchMock.mockClear().mockImplementation(async ({ params }) => {
    const { limit, offset } = params as Record<string, string>;
    return rows.slice(Number(offset), Number(offset) + Number(limit));
  });
  try {
    const { result, rerender } = renderHook(
      (enabled) =>
        useWaveActivityLogs({
          waveId: "w",
          connectedProfileHandle: "h",
          reverse: false,
          dropId: "d",
          logTypes: ["DROP_VOTE_EDIT"],
          enabled,
        }),
      {
        initialProps: true,
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }
    );
    expect(fetchMock).not.toHaveBeenCalled();
    rows[99] = { id: "updated" };
    await act(() => jest.advanceTimersByTimeAsync(30_050));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "waves/w/logs",
        params: {
          limit: "100",
          offset: "0",
          drop_id: "d",
          log_types: "DROP_VOTE_EDIT",
        },
      })
    );
    expect(result.current.logs).toEqual(rows.slice(0, 100));

    await act(async () => {
      await result.current.fetchNextPage();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ limit: "20", offset: "100" }),
      })
    );
    rows.unshift({ id: "recent" });
    await act(() => jest.advanceTimersByTimeAsync(30_050));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.current.logs).toEqual(rows.slice(0, 120));

    rows = rows.slice(0, 40);
    await act(() => jest.advanceTimersByTimeAsync(30_050));
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(result.current.logs).toEqual(rows);
    expect(result.current.hasNextPage).toBe(false);
    rerender(false);
    await act(() => jest.advanceTimersByTimeAsync(60_000));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  } finally {
    client.clear();
    jest.useRealTimers();
    fetchMock.mockResolvedValue([{ id: "1" }, { id: "2" }]);
  }
});

test("fetches logs", async () => {
  const { result } = renderHook(
    () =>
      useWaveActivityLogs({
        waveId: "w",
        connectedProfileHandle: "h",
        reverse: false,
        dropId: null,
        logTypes: [],
      }),
    { wrapper: createWrapper() }
  );
  await waitFor(() => expect(result.current.logs.length).toBe(2));
});

test("reverses logs when reverse true", async () => {
  const { result } = renderHook(
    () =>
      useWaveActivityLogs({
        waveId: "w",
        connectedProfileHandle: "h",
        reverse: true,
        dropId: null,
        logTypes: [],
      }),
    { wrapper: createWrapper() }
  );
  await waitFor(() => expect(result.current.logs[0]?.id).toBe("2"));
});

test("prefetches logs on mount", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const spy = jest.spyOn(queryClient, "prefetchInfiniteQuery");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  renderHook(
    () =>
      useWaveActivityLogs({
        waveId: "w",
        connectedProfileHandle: "h",
        reverse: false,
        dropId: null,
        logTypes: [],
      }),
    { wrapper }
  );
  expect(spy).toHaveBeenCalled();
});

test.each([false, true])(
  "preserves nullable historical timestamps, proxy and contents in server order (reverse %s)",
  async (reverse) => {
    const historical = {
      id: "old",
      created_at: null,
      invoker_proxy: { id: "retained-proxy" },
      contents: { oldVote: 7, newVote: 0, reason: "CREDIT_OVERSPENT" },
    };
    const recent = {
      id: "new",
      created_at: "2026-10-20T00:00:00Z",
      contents: { oldVote: 0, newVote: 3 },
    };
    const logs = [historical, recent];
    jest.mocked(commonApiFetch).mockResolvedValue(logs);
    const { result } = renderHook(
      () =>
        useWaveActivityLogs({
          waveId: "w",
          connectedProfileHandle: "h",
          reverse,
          dropId: null,
          logTypes: [],
        }),
      { wrapper: createWrapper() }
    );
    await waitFor(() =>
      expect(result.current.logs.map((log) => log.id)).toEqual(
        reverse ? ["new", "old"] : ["old", "new"]
      )
    );
    expect(result.current.logs.find((log) => log.id === "old")).toBe(
      historical
    );
    expect(historical.created_at).toBeNull();
    expect(historical.invoker_proxy).toEqual({ id: "retained-proxy" });
    expect(historical.contents).toEqual({
      oldVote: 7,
      newVote: 0,
      reason: "CREDIT_OVERSPENT",
    });
    expect(logs.map((log) => log.id)).toEqual(["old", "new"]);
  }
);
