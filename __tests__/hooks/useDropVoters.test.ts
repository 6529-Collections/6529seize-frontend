import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import React from "react";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useDropVoters } from "@/hooks/useDropVoters";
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

describe("useDropVoters", () => {
  beforeEach(() => {
    mockViewer = null;
    mockCommonApiFetch.mockReset();
    mockCommonApiFetch.mockResolvedValue({
      data: [],
      count: 0,
      page: 1,
      next: false,
    });
  });

  it("stays disabled until enabled", () => {
    const queryClient = createQueryClient();

    const { result } = renderHook(
      () => useDropVoters({ dropId: "drop-1", enabled: false }),
      { wrapper: createWrapper(queryClient) }
    );

    expect(result.current.voters).toEqual([]);
    expect(mockCommonApiFetch).not.toHaveBeenCalled();
  });

  it("fetches voters with the drop V2 endpoint and params", async () => {
    const queryClient = createQueryClient();
    mockCommonApiFetch.mockResolvedValue({
      data: [{ voter: { id: "v1" }, vote: 100 }],
      count: 1,
      page: 1,
      next: false,
    });

    const { result } = renderHook(
      () => useDropVoters({ dropId: "drop-1", enabled: true }),
      { wrapper: createWrapper(queryClient) }
    );

    await waitFor(() => expect(result.current.voters).toHaveLength(1));
    expect(mockCommonApiFetch).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
      errorMode: "structured",
      onDisplaySource: expect.any(Function),
      endpoint: "v2/drops/drop-1/votes",
      params: {
        page_size: "20",
        page: "1",
        sort_direction: "DESC",
      },
    });
  });

  it("fetches the next voters page", async () => {
    const queryClient = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce({
        data: [{ voter: { id: "v1" }, vote: 100 }],
        count: 2,
        page: 1,
        next: true,
      })
      .mockResolvedValueOnce({
        data: [{ voter: { id: "v2" }, vote: -50 }],
        count: 2,
        page: 2,
        next: false,
      });

    const { result } = renderHook(
      () => useDropVoters({ dropId: "drop-1", enabled: true }),
      { wrapper: createWrapper(queryClient) }
    );

    await waitFor(() => expect(result.current.voters).toHaveLength(1));
    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.voters).toHaveLength(2));
    expect(mockCommonApiFetch).toHaveBeenLastCalledWith({
      signal: expect.any(AbortSignal),
      errorMode: "structured",
      onDisplaySource: expect.any(Function),
      endpoint: "v2/drops/drop-1/votes",
      params: {
        page_size: "20",
        page: "2",
        sort_direction: "DESC",
      },
    });
  });

  it("keeps separate cache entries per drop", async () => {
    const queryClient = createQueryClient();

    renderHook(() => useDropVoters({ dropId: "drop-1", enabled: true }), {
      wrapper: createWrapper(queryClient),
    });
    renderHook(() => useDropVoters({ dropId: "drop-2", enabled: true }), {
      wrapper: createWrapper(queryClient),
    });

    await waitFor(() => expect(mockCommonApiFetch).toHaveBeenCalledTimes(2));
    expect(
      queryClient.getQueryCache().findAll({ queryKey: [QueryKey.DROP_VOTERS] })
    ).toHaveLength(2);
  });

  it("discards another viewer\x27s voters and revokes the current page on denial", async () => {
    const client = createQueryClient();
    mockCommonApiFetch
      .mockResolvedValueOnce({
        data: [{ voter: { id: "first" }, vote: 9 }],
        page: 1,
        next: false,
      })
      .mockResolvedValueOnce({
        data: [{ voter: { id: "proxy" }, vote: 0 }],
        page: 1,
        next: false,
      })
      .mockRejectedValueOnce({ status: 403 });
    const { result, rerender } = renderHook(
      () => useDropVoters({ dropId: "one" }),
      {
        wrapper: createWrapper(client),
      }
    );
    await waitFor(() =>
      expect(result.current.voters[0]?.voter.id).toBe("first")
    );
    mockViewer = "proxy";
    rerender();
    expect(result.current.voters).toEqual([]);
    await waitFor(() =>
      expect(result.current.voters[0]?.voter.id).toBe("proxy")
    );
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.voters).toEqual([]);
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
          return {
            page: 1,
            count: 2,
            next: true,
            data: [{ voter: { id: "old" } }],
          };
        })
        .mockImplementationOnce(async ({ onDisplaySource }) => {
          onDisplaySource?.(mode, mode === "completed" ? stamp("c") : null);
          return {
            page: 2,
            count: 2,
            next: false,
            data: [{ voter: { id: "mixed" } }],
          };
        })
        .mockImplementationOnce(async ({ onDisplaySource }) => {
          onDisplaySource?.(mode, mode === "completed" ? stamp("c") : null);
          return {
            page: 1,
            count: 1,
            next: false,
            data: [{ voter: { id: "current" } }],
          };
        });
      const { result } = renderHook(() => useDropVoters({ dropId: "one" }), {
        wrapper: createWrapper(createQueryClient()),
      });
      await waitFor(() => expect(result.current.hasNextPage).toBe(true));
      await act(async () => {
        await result.current.fetchNextPage();
      });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.hasNextPage).toBe(false);
      expect(result.current.voters).toHaveLength(1);
      expect(result.current.voters[0]?.voter.id).toBe("old");
      await act(async () => {
        await result.current.refetch();
      });
      expect(mockCommonApiFetch).toHaveBeenCalledTimes(3);
      expect(mockCommonApiFetch.mock.calls[2]?.[0]?.params).toMatchObject({
        page: "1",
      });
      await waitFor(() =>
        expect(result.current.voters[0]?.voter.id).toBe("current")
      );
    }
  );
});
