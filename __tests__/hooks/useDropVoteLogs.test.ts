import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";
import type { ApiDropVoteEditLog } from "@/generated/models/ApiDropVoteEditLog";
import { act, renderHook, waitFor } from "@testing-library/react";
import React from "react";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useDropVoteLogs } from "@/hooks/useDropVoteLogs";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("@/components/react-query-wrapper/utils/query-utils", () => ({
  getDefaultQueryRetry: jest.fn(() => ({ retry: () => false })),
}));

const mockCommonApiFetch = commonApiFetch as jest.MockedFunction<
  typeof commonApiFetch
>;

let mockViewer: string | null = null;
jest.mock("@/hooks/useProfileQueryViewer", () => ({
  useProfileQueryViewer: () => mockViewer,
  PENDING_PROFILE_QUERY_VIEWER: "pending",
}));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => mockViewer,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "aa".repeat(32) },
}));
const head = (root: string) => ({
  ready: true,
  head: {
    network: "0x" + "aa".repeat(32),
    height: 51,
    root: "0x" + root.repeat(64),
  },
  finalized: { height: 30 },
});

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
        staleTime: 0,
      },
    },
  });

const createWrapper = (queryClient: QueryClient) => {
  return function Wrapper({
    children,
  }: {
    readonly children: React.ReactNode;
  }) {
    return React.createElement(
      QueryClientProvider,
      { client: queryClient },
      children
    );
  };
};

describe("useDropVoteLogs", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockViewer = null;
    mockCommonApiFetch.mockReset();
    mockCommonApiFetch.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("stays disabled until enabled", () => {
    const queryClient = createQueryClient();

    const { result } = renderHook(
      () => useDropVoteLogs({ dropId: "drop-1", enabled: false }),
      { wrapper: createWrapper(queryClient) }
    );

    expect(result.current.logs).toEqual([]);
    expect(mockCommonApiFetch).not.toHaveBeenCalled();
  });

  it("fetches logs with the drop V2 endpoint and params", async () => {
    const queryClient = createQueryClient();
    mockCommonApiFetch.mockResolvedValue([
      { id: "l1", old_vote: 0, new_vote: 100 },
    ]);

    const { result } = renderHook(
      () => useDropVoteLogs({ dropId: "drop-1", enabled: true }),
      { wrapper: createWrapper(queryClient) }
    );

    await waitFor(() => expect(result.current.logs).toHaveLength(1));
    expect(mockCommonApiFetch).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
      errorMode: "structured",
      onDisplaySource: expect.any(Function),
      endpoint: "v2/drops/drop-1/votes/logs",
      params: {
        limit: "20",
        offset: "0",
        sort_direction: "DESC",
      },
    });
  });

  it("fetches the next logs page by offset", async () => {
    const queryClient = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce(
        Array.from({ length: 20 }).map((_, index) => ({ id: `l${index}` }))
      )
      .mockResolvedValueOnce([{ id: "l20" }]);

    const { result } = renderHook(
      () => useDropVoteLogs({ dropId: "drop-1", enabled: true }),
      { wrapper: createWrapper(queryClient) }
    );

    await waitFor(() => expect(result.current.logs).toHaveLength(20));
    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.logs).toHaveLength(21));
    expect(mockCommonApiFetch).toHaveBeenLastCalledWith({
      signal: expect.any(AbortSignal),
      errorMode: "structured",
      onDisplaySource: expect.any(Function),
      endpoint: "v2/drops/drop-1/votes/logs",
      params: {
        limit: "20",
        offset: "20",
        sort_direction: "DESC",
      },
    });
  });

  it("keeps separate cache entries per drop", async () => {
    const queryClient = createQueryClient();

    renderHook(() => useDropVoteLogs({ dropId: "drop-1", enabled: true }), {
      wrapper: createWrapper(queryClient),
    });
    renderHook(() => useDropVoteLogs({ dropId: "drop-2", enabled: true }), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(mockCommonApiFetch).toHaveBeenCalledTimes(2));
    expect(
      queryClient
        .getQueryCache()
        .findAll({ queryKey: [QueryKey.DROP_VOTE_LOGS] })
    ).toHaveLength(2);
  });

  it("does not show a previous entry or another viewer's protected logs", async () => {
    const client = createQueryClient();
    let resolve!: (rows: ApiDropVoteEditLog[]) => void;
    mockCommonApiFetch
      .mockResolvedValueOnce([{ id: "old" }])
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          })
      )
      .mockResolvedValueOnce([{ id: "new" }]);
    const { result, rerender } = renderHook(
      (id: string) => useDropVoteLogs({ dropId: id }),
      { wrapper: createWrapper(client), initialProps: "one" }
    );
    await waitFor(() => expect(result.current.logs[0]?.id).toBe("old"));
    rerender("two");
    expect(result.current.logs).toEqual([]);
    const signal = mockCommonApiFetch.mock.calls[1]?.[0]?.signal;
    mockViewer = "proxy";
    rerender("two");
    expect(result.current.logs).toEqual([]);
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      resolve([{ id: "late" } as ApiDropVoteEditLog]);
    });
    await waitFor(() => expect(result.current.logs[0]?.id).toBe("new"));
  });

  it("drops cached rows on access loss and does not retry a denial on the same stamp", async () => {
    const client = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce([{ id: "old" }])
      .mockRejectedValue({ status: 404 });
    const { result } = renderHook(() => useDropVoteLogs({ dropId: "one" }), {
      wrapper: createWrapper(client),
    });
    await waitFor(() => expect(result.current.logs).toHaveLength(1));
    const read = jest.fn().mockResolvedValue(head("a"));
    const stop = followCanonicalDisplay(client, read);
    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_010);
      });
      expect(result.current.logs).toEqual([]);
      expect(result.current.isError).toBe(true);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(6_000);
      });
      expect(mockCommonApiFetch).toHaveBeenCalledTimes(2);
    } finally {
      stop?.();
    }
  });

  it("replaces the displayed pages at head and on a same-height rollback", async () => {
    const client = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "live", old_vote: 3, new_vote: 0 }])
      .mockResolvedValue([]);
    const { result } = renderHook(() => useDropVoteLogs({ dropId: "one" }), {
      wrapper: createWrapper(client),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const read = jest.fn().mockResolvedValue(head("a"));
    const stop = followCanonicalDisplay(client, read);
    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_010);
      });
      read.mockResolvedValue(head("b"));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_010);
      });
      expect(result.current.logs).toEqual([
        { id: "live", old_vote: 3, new_vote: 0 },
      ]);
      read.mockResolvedValue(head("c"));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_010);
      });
      expect(result.current.logs).toEqual([]);
      expect(result.current.hasNextPage).toBe(false);
    } finally {
      stop?.();
    }
  });

  it("rechecks when reopened, even before garbage collection", async () => {
    const client = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce([{ id: "old" }])
      .mockRejectedValue({ status: 503 });
    const { result, rerender } = renderHook(
      (enabled: boolean) => useDropVoteLogs({ dropId: "one", enabled }),
      { wrapper: createWrapper(client), initialProps: true }
    );
    await waitFor(() => expect(result.current.logs).toHaveLength(1));
    rerender(false);
    expect(result.current.logs).toEqual([]);
    rerender(true);
    expect(result.current.logs).toEqual([]);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.logs).toEqual([]);
  });
  it.each([
    null,
    "not-a-stamp",
    "0x" + "a".repeat(64) + ":01:0x" + "b".repeat(64),
  ])("fails closed for an invalid completed log stamp %s", async (stamp) => {
    mockCommonApiFetch.mockImplementationOnce(async ({ onDisplaySource }) => {
      onDisplaySource?.("completed", stamp);
      return [{ id: "unverified" }];
    });
    const { result } = renderHook(() => useDropVoteLogs({ dropId: "one" }), {
      wrapper: createWrapper(createQueryClient()),
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.logs).toEqual([]);
    expect(result.current.hasNextPage).toBe(false);
    expect(mockCommonApiFetch).toHaveBeenCalledTimes(1);
  });

  it.each(["finalized", "changed root"])(
    "retains only the coherent first page on %s until a fresh read",
    async (reason) => {
      const stamp = (hex: string) =>
        "0x" + "a".repeat(64) + ":51:0x" + hex.repeat(64);
      const mode = reason === "finalized" ? "finalized" : "completed";
      mockCommonApiFetch
        .mockImplementationOnce(async ({ onDisplaySource }) => {
          onDisplaySource?.("completed", stamp("b"));
          return Array.from({ length: 20 }, () => ({ id: "old" }));
        })
        .mockImplementationOnce(async ({ onDisplaySource }) => {
          onDisplaySource?.(mode, mode === "completed" ? stamp("c") : null);
          return [{ id: "mixed" }];
        })
        .mockImplementationOnce(async ({ onDisplaySource }) => {
          onDisplaySource?.(mode, mode === "completed" ? stamp("c") : null);
          return [{ id: "current" }];
        });
      const { result } = renderHook(() => useDropVoteLogs({ dropId: "one" }), {
        wrapper: createWrapper(createQueryClient()),
      });
      await waitFor(() => expect(result.current.hasNextPage).toBe(true));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.hasNextPage).toBe(false);
      expect(result.current.logs).toHaveLength(20);
      expect(result.current.logs[0]?.id).toBe("old");
      await act(async () => {
        await result.current.refetch();
      });
      expect(mockCommonApiFetch).toHaveBeenCalledTimes(3);
      expect(mockCommonApiFetch.mock.calls[2]?.[0]?.params).toMatchObject({
        offset: "0",
      });
      await waitFor(() => expect(result.current.logs[0]?.id).toBe("current"));
    }
  );
});
