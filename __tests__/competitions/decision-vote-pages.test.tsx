import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import {
  useDecisionActivity,
  useDecisionVoters,
} from "@/hooks/competitions/useDecisionVotes";
import { commonApiFetch } from "@/services/api/common-api";
import { readDisplayResponse } from "@/services/api/display-response";

let mockViewer = "p1";
let mockSession = "account1";
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => mockViewer,
}));
jest.mock("@/hooks/useProfileQueryViewer", () => ({
  useProfileQueryViewer: () => mockSession,
  PENDING_PROFILE_QUERY_VIEWER: "pending",
}));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => mockSession,
}));
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));

const api = jest.mocked(commonApiFetch);
const identity = { waveId: "w", competitionId: "d" };
const stamp = (c: string, boundary = "c") =>
  `0x${"a".repeat(64)}:12:0x${c.repeat(64)}:${boundary.repeat(64)}`;
const first = {
  "X-6529-Display": "completed",
  "X-6529-Vote-Stamp": stamp("b"),
};
function reply(body: unknown, headers: Record<string, string> = first) {
  api.mockImplementationOnce(async ({ onDisplaySource }) => {
    readDisplayResponse(
      "https://example.org",
      new Headers(headers),
      onDisplaySource
    );
    return body;
  });
}
const page = (id: string, votes: number, spent: number, more = false) => ({
  data: [{ profile_id: id, votes, credit_spent: spent }],
  has_more: more,
  next_cursor: more ? "cursor" : null,
});
let client: QueryClient;
beforeEach(() => {
  api.mockReset();
  mockViewer = "p1";
  mockSession = "account1";
  client = new QueryClient();
});
afterEach(() => client.clear());

function wrapper({ children }: PropsWithChildren) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

it("reads both totals without a custom request header and refreshes a replaced block", async () => {
  reply(page("x", 0, 6, true));
  reply(page("y", -3, 3));
  const { result } = renderHook(() => useDecisionVoters(identity), { wrapper });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  expect(api.mock.calls[0]?.[0].headers).toBeUndefined();
  expect(result.current.freshness).toBe("competitions.voteListCompleted");
  expect(api).toHaveBeenCalledWith(
    expect.objectContaining({
      endpoint: "v3/waves/w/competitions/d/voters",
      params: { limit: "50" },
      cache: "no-store",
    })
  );
  await act(async () => {
    await result.current.fetchNextPage();
  });
  await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
  expect(api.mock.calls[1]?.[0].params).toEqual({
    limit: "50",
    cursor: "cursor",
  });
  reply(page("z", 8, 8), { ...first, "X-6529-Vote-Stamp": stamp("d") });
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() => expect(result.current.data?.pages).toHaveLength(1));
  expect(result.current.data?.pages[0]?.data[0]?.profile_id).toBe("z");
  reply({ data: [], has_more: false, next_cursor: null }, {});
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() => expect(result.current.data?.pages[0]?.data).toEqual([]));
  expect(result.current.freshness).toBe("competitions.voteListRecorded");
  reply(page("a", 2, 2), { "X-6529-Display": "finalized" });
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() =>
    expect(result.current.freshness).toBe("competitions.voteListFinalized")
  );
});

it.each([
  { ...first, "X-6529-Vote-Stamp": stamp("d") },
  { ...first, "X-6529-Vote-Stamp": stamp("b", "f") },
  { "X-6529-Display": "finalized" },
  {},
] as Record<string, string>[])(
  "retains only the coherent prefix until explicit restart %j",
  async (headers) => {
    reply(page("x", 3, 3, true));
    reply(page("y", 4, 4), headers);
    const { result } = renderHook(() => useDecisionVoters(identity), {
      wrapper,
    });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    await act(async () => {
      await result.current.fetchNextPage();
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.freshness).toBe("competitions.voteListPrevious");
    expect(result.current.data?.pages).toHaveLength(1);
    expect(api).toHaveBeenCalledTimes(2);
    reply(page("z", 1, 1), headers);
    act(() => result.current.restart());
    await waitFor(() =>
      expect(result.current.data?.pages[0]?.data[0]?.profile_id).toBe("z")
    );
    expect(api.mock.calls[2]?.[0].params).toEqual({ limit: "50" });
  }
);

it("rejects a repeated legacy activity row and restarts at zero", async () => {
  reply(Array.from({ length: 50 }, (_, i) => ({ id: String(i) })), {});
  reply([{ id: "49" }], {});
  const { result } = renderHook(() => useDecisionActivity(identity), {
    wrapper,
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  await act(async () => {
    await result.current.fetchNextPage();
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();
  reply([{ id: "new" }], {});
  act(() => result.current.restart());
  await waitFor(() =>
    expect(result.current.data?.pages[0]?.data[0]?.id).toBe("new")
  );
  expect(api.mock.calls[2]?.[0].params).toEqual({ offset: "0", limit: "50" });
});

it("fences activity offsets and clears denied rows across later failures", async () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ id: String(i) }));
  reply(rows);
  reply([{ id: "last" }]);
  const { result } = renderHook(() => useDecisionActivity(identity), {
    wrapper,
  });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  await act(async () => {
    await result.current.fetchNextPage();
  });
  await waitFor(() => expect(result.current.data?.pages).toHaveLength(2));
  expect(api.mock.calls[1]?.[0].headers).toBeUndefined();
  expect(api.mock.calls[1]?.[0]).toMatchObject({
    endpoint: "v3/waves/w/competitions/d/activity",
    params: { limit: "50", offset: "50" },
  });
  api.mockRejectedValueOnce(
    Object.assign(new Error("Forbidden"), { status: 403 })
  );
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() => expect(result.current.data).toBeUndefined());
  api.mockRejectedValueOnce(new Error("Failed to fetch"));
  await act(async () => {
    await client.invalidateQueries();
  });
  expect(result.current.data).toBeUndefined();
});

it("keeps the last coherent rows on a transport failure but clears them on pause", async () => {
  reply(page("old", 3, 3, true));
  const { result } = renderHook(() => useDecisionVoters(identity), { wrapper });
  await waitFor(() => expect(result.current.hasNextPage).toBe(true));
  api.mockRejectedValueOnce(new Error("Failed to fetch"));
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() =>
    expect(result.current.freshness).toBe("competitions.voteListPrevious")
  );
  expect(result.current.data?.pages[0]?.data[0]?.profile_id).toBe("old");

  try {
    act(() => {
      onlineManager.setOnline(false);
      void client.invalidateQueries();
    });
    await waitFor(() => expect(result.current.data).toBeUndefined());
    expect(result.current.freshness).toBeNull();
    expect(api).toHaveBeenCalledTimes(2);
  } finally {
    reply(page("current", 6, 6));
    act(() => onlineManager.setOnline(true));
  }
  await waitFor(() =>
    expect(result.current.data?.pages[0]?.data[0]?.profile_id).toBe("current")
  );
});

it("drops the previous account, proxy and decision immediately", async () => {
  reply([{ id: "one" }]);
  const { result, rerender } = renderHook(useDecisionActivity, {
    wrapper,
    initialProps: identity,
  });
  await waitFor(() =>
    expect(result.current.data?.pages[0]?.data).toHaveLength(1)
  );
  mockViewer = "p1:proxy";
  reply([{ id: "two" }]);
  rerender(identity);
  expect(result.current.data).toBeUndefined();
  await waitFor(() =>
    expect(result.current.data?.pages[0]?.data[0]?.id).toBe("two")
  );
  mockSession = "account2";
  reply([]);
  rerender(identity);
  expect(result.current.data).toBeUndefined();
  await waitFor(() => expect(result.current.data?.pages[0]?.data).toEqual([]));
  reply([]);
  rerender({ ...identity, competitionId: "next" });
  expect(result.current.data).toBeUndefined();
});

it.each([
  [page("x", 8, 3), first],
  [page("x", 2, 3), first],
  [
    page("x", 2, 2),
    { ...first, "X-6529-Vote-Stamp": stamp("b").slice(0, -65) },
  ],
  [page("x", 2, 2), { ...first, "X-6529-Vote-Stamp": "bad" }],
  [
    {
      ...page("x", 0, 0),
      data: [...page("x", 0, 0).data, ...page("x", 2, 2).data],
    },
    first,
  ],
] as const)("rejects unsafe snapshots %#", async (body, headers) => {
  reply(body, headers);
  const { result } = renderHook(() => useDecisionVoters(identity), { wrapper });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.data).toBeUndefined();
  expect(api).toHaveBeenCalledTimes(1);
});
