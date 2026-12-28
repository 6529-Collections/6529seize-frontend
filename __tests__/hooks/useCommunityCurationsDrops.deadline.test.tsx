import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";
import type { ApiDropV2PageWithoutCount } from "@/generated/models/ApiDropV2PageWithoutCount";
import {
  COMMUNITY_CURATIONS_DROPS_QUERY_KEY,
  useCommunityCurationsDrops,
} from "@/hooks/useCommunityCurationsDrops";
import { commonApiFetch } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

const read = jest.mocked(commonApiFetch);
const limit = 12;
const queryKey = [COMMUNITY_CURATIONS_DROPS_QUERY_KEY, { limit }];
const page = { data: [], page: 1, next: false };

const renderFeed = (client: QueryClient) =>
  renderHook(() => useCommunityCurationsDrops({ limit }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

describe("Profile Waves Feed first read", () => {
  let client: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    read.mockReset();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: 2, retryDelay: 0, gcTime: Infinity },
      },
    });
  });

  afterEach(() => {
    client.clear();
    jest.useRealTimers();
  });

  it("offers manual retry after 20s even if abort is ignored and ignores late data", async () => {
    const hung = createDeferredPromise<ApiDropV2PageWithoutCount>();
    read.mockReturnValueOnce(hung.promise).mockResolvedValueOnce(page);
    const { result } = renderFeed(client);
    const signal = read.mock.calls[0]?.[0].signal;

    await advance(19_999);
    expect(result.current.isLoading).toBe(true);
    expect(signal?.aborted).toBe(false);
    await advance(1);
    expect(signal?.aborted).toBe(true);
    await advance(5);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.name).toBe("TimeoutError");
    expect(read).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.refetch({ cancelRefetch: false });
    });
    hung.resolve({ ...page, next: true });
    await advance(20_001);
    expect(read).toHaveBeenCalledTimes(2);
    expect(read.mock.calls[1]?.[0].signal?.aborted).toBe(false);
    expect(result.current.isSuccess).toBe(true);
    expect(result.current.hasNextPage).toBe(false);
  });

  it("still allows a read to fill the cache after the last observer leaves", async () => {
    const pending = createDeferredPromise<ApiDropV2PageWithoutCount>();
    read.mockReturnValueOnce(pending.promise);
    const { unmount } = renderFeed(client);
    const signal = read.mock.calls[0]?.[0].signal;
    unmount();
    pending.resolve(page);
    await advance(20_001);
    expect(signal?.aborted).toBe(false);
    expect(client.getQueryData(queryKey)).toEqual({
      pages: [page],
      pageParams: [1],
    });
  });

  it("keeps explicit query cancellation reverted even when the deadline passes", async () => {
    const pending = createDeferredPromise<ApiDropV2PageWithoutCount>();
    read.mockReturnValueOnce(pending.promise);
    const { result } = renderFeed(client);
    await act(async () => {
      await client.cancelQueries({ queryKey });
    });
    await advance(20_001);
    expect(read.mock.calls[0]?.[0].signal?.aborted).toBe(true);
    pending.resolve(page);
    await advance(5);
    expect(result.current.isError).toBe(false);
    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.data).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("preserves the client's ordinary retry decision and clears each deadline", async () => {
    const failure = new Error("offline");
    const retry = jest.fn((failureCount: number) => failureCount === 0);
    client.setQueryDefaults(queryKey, { retry });
    read.mockRejectedValueOnce(failure).mockResolvedValueOnce(page);
    const { result } = renderFeed(client);
    await advance(20_001);
    expect(retry).toHaveBeenCalledWith(0, failure);
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.current.isSuccess).toBe(true);
    expect(read.mock.calls[0]?.[0].signal?.aborted).toBe(false);
    expect(read.mock.calls[1]?.[0].signal?.aborted).toBe(false);
  });

  it("does not retry a failure rejected by the configured policy", async () => {
    const failure = new Error("no access");
    client.setQueryDefaults(queryKey, { retry: false });
    read.mockRejectedValue(failure);
    const { result } = renderFeed(client);
    await advance(20_001);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe(failure);
    expect(read.mock.calls[0]?.[0].signal?.aborted).toBe(false);
  });

  it("leaves cached page-one refreshes and subsequent pages unbounded", async () => {
    const first = { ...page, next: true };
    client.setQueryData(queryKey, { pages: [first], pageParams: [1] });
    const refresh = createDeferredPromise<ApiDropV2PageWithoutCount>();
    const more = createDeferredPromise<ApiDropV2PageWithoutCount>();
    read.mockReturnValueOnce(refresh.promise).mockReturnValueOnce(more.promise);
    const { result } = renderFeed(client);
    const refreshing = result.current.refetch();
    await advance(20_001);
    expect(read.mock.calls[0]?.[0].signal).toBeUndefined();
    expect(result.current.isRefetching).toBe(true);
    refresh.resolve(first);
    await act(async () => {
      await refreshing;
    });
    const loadingMore = result.current.fetchNextPage();
    await advance(20_001);
    expect(read.mock.calls[1]?.[0].signal).toBeUndefined();
    expect(result.current.isFetchingNextPage).toBe(true);
    more.resolve({ ...page, page: 2 });
    await act(async () => {
      await loadingMore;
    });
    await advance(5);
    expect(result.current.data?.pageParams).toEqual([1, 2]);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
