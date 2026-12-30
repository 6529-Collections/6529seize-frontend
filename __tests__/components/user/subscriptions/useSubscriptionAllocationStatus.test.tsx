import { useSubscriptionAllocationStatus } from "@/components/user/subscriptions/useSubscriptionAllocationStatus";
import { commonApiFetch } from "@/services/api/common-api";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  getStructuredApiErrorStatus: (error: { status?: number }) => error.status,
}));
const fetchMock = jest.mocked(commonApiFetch);
const profileKey =
  "0x1111111111111111111111111111111111111111-0x2222222222222222222222222222222222222222";
const baseProps = {
  profileKey,
  contract: "0xcontract",
  tokenId: 548,
  first: true,
  subscribed: true,
};
let client: QueryClient;
function wrapper({ children }: Readonly<{ children: ReactNode }>) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  fetchMock.mockReset();
});
afterEach(() => {
  client.clear();
  onlineManager.setOnline(true);
});

const finalQueryKey = [
  "consolidation-final-subscription",
  `${profileKey}-${baseProps.contract}-${baseProps.tokenId}`,
];
const cutoffQueryKey = [...finalQueryKey, "after-cutoff"];

describe("allocation polling", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([{ waitForRefresh: true }, { verifyAbsence: true }])(
    "confirms publication immediately then polls the final allocation once per minute (%j)",
    async (verification) => {
      let paymentReads = 0;
      let publicationReads = 0;
      let paid = false;
      fetchMock.mockImplementation(async ({ endpoint }) => {
        if (endpoint.startsWith("subscriptions/")) {
          paymentReads++;
          if (!paid) throw { status: 404 };
          return { phase: "Phase 1", phase_position: 0 };
        }
        publicationReads++;
        return { has_distribution: true, allocations: [] };
      });
      const { result } = renderHook(
        () =>
          useSubscriptionAllocationStatus({ ...baseProps, ...verification }),
        { wrapper }
      );
      await waitFor(() => expect(result.current.hasNoAllocation).toBe(true));
      expect(paymentReads).toBe(2);
      expect(publicationReads).toBe(1);
      await act(() => jest.advanceTimersByTimeAsync(60_000));
      expect(paymentReads).toBe(3);
      expect(publicationReads).toBe(2);
      paid = true;
      await act(() => jest.advanceTimersByTimeAsync(60_000));
      expect(paymentReads).toBe(4);
      expect(publicationReads).toBe(3);
      expect(result.current.final?.phase).toBe("Phase 1");
      expect(result.current.hasNoAllocation).toBe(false);
    }
  );

  it("resumes the base poll when publication evidence is withdrawn", async () => {
    let published = true;
    let paymentReads = 0;
    fetchMock.mockImplementation(async ({ endpoint }) => {
      if (!endpoint.startsWith("subscriptions/")) {
        return { has_distribution: published, allocations: [] };
      }
      paymentReads++;
      if (published) throw { status: 404 };
      return { phase: "Phase 2", phase_position: 1 };
    });
    const { result } = renderHook(
      () =>
        useSubscriptionAllocationStatus({ ...baseProps, verifyAbsence: true }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.hasNoAllocation).toBe(true));
    published = false;
    await act(async () => {
      await client.invalidateQueries({
        queryKey: ["subscription-distribution-publication"],
      });
    });
    await waitFor(() => expect(result.current.hasNoAllocation).toBe(false));
    await act(() => jest.advanceTimersByTimeAsync(60_050));
    expect(paymentReads).toBe(3);
    expect(result.current.final?.phase).toBe("Phase 2");
  });
});

it("waits for one fresh cutoff read, then retains the result during background refreshes", async () => {
  const cached = { phase: "Phase 1", phase_position: 0 };
  client.setQueryData(cutoffQueryKey, cached);
  let completeRead!: (value: typeof cached) => void;
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        completeRead = resolve;
      })
  );
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, waitForRefresh: true }),
    { wrapper }
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(result.current.final).toEqual(cached);
  expect(result.current.isLoading).toBe(true);

  act(() => completeRead(cached));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  act(() => {
    void client.refetchQueries({ queryKey: cutoffQueryKey });
  });
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(client.isFetching()).toBe(1);
  expect(result.current.final).toEqual(cached);
  expect(result.current.isLoading).toBe(false);
  act(() => completeRead(cached));
  await waitFor(() => expect(client.isFetching()).toBe(0));
});

it("does not treat a paused cutoff refresh as verified cached payment evidence", async () => {
  const cached = { phase: "Phase 1", phase_position: 0 };
  client.setQueryData(cutoffQueryKey, cached);
  onlineManager.setOnline(false);
  fetchMock.mockResolvedValue(cached);
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, waitForRefresh: true }),
    { wrapper }
  );
  expect(result.current.final).toEqual(cached);
  expect(result.current.isLoading).toBe(true);
  expect(fetchMock).not.toHaveBeenCalled();
  act(() => onlineManager.setOnline(true));
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("reports absent allocation only after distribution is published", async () => {
  fetchMock.mockImplementation(async ({ endpoint }) => {
    if (endpoint.startsWith("subscriptions/")) throw { status: 404 };
    return { has_distribution: true, allocations: [] };
  });
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus(baseProps),
    { wrapper }
  );
  await waitFor(() => expect(result.current.hasNoAllocation).toBe(true));
  expect(fetchMock).toHaveBeenCalledWith(
    expect.objectContaining({
      params: { wallet: profileKey.split("-")[0] },
      includeWalletAuth: false,
    })
  );
});

it("does not reuse an Upcoming Drops request that started before the cutoff", async () => {
  let rejectBefore!: () => void;
  let finishAfter!: () => void;
  let paymentReads = 0;
  const paid = { phase: "Phase 1", phase_position: 0 };
  fetchMock.mockImplementation(({ endpoint }) => {
    if (!endpoint.startsWith("subscriptions/"))
      return Promise.resolve({ has_distribution: true, allocations: [] });
    paymentReads += 1;
    return new Promise((resolve, reject) => {
      if (paymentReads === 1) rejectBefore = () => reject({ status: 404 });
      else finishAfter = () => resolve(paid);
    });
  });
  renderHook(() => useSubscriptionAllocationStatus(baseProps), { wrapper });
  await waitFor(() => expect(paymentReads).toBe(1));
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, waitForRefresh: true }),
    { wrapper }
  );
  await waitFor(() => expect(paymentReads).toBe(2));
  act(() => rejectBefore());
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  expect(result.current.final).toBeUndefined();
  expect(result.current.isLoading).toBe(true);
  act(() => finishAfter());
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.final).toEqual(paid);
});

it("keeps a cutoff 404 neutral until the distribution is published", async () => {
  let published = false;
  fetchMock.mockImplementation(async ({ endpoint }) => {
    if (endpoint.startsWith("subscriptions/")) throw { status: 404 };
    return { has_distribution: published, allocations: [] };
  });
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, waitForRefresh: true }),
    { wrapper }
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(result.current.hasNoAllocation).toBe(false);
  expect(result.current.isLoading).toBe(true);
  published = true;
  await act(async () => {
    await client.invalidateQueries({
      queryKey: ["subscription-distribution-publication"],
    });
  });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.hasNoAllocation).toBe(true);
});

it("reports a failed cutoff publication check as unavailable", async () => {
  fetchMock
    .mockRejectedValueOnce({ status: 404 })
    .mockRejectedValueOnce({ status: 500 });
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, waitForRefresh: true }),
    { wrapper }
  );
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.hasNoAllocation).toBe(false);
});

it("reads payment again after publication before proving absence", async () => {
  let reads = 0;
  const paid = { phase: "Phase 1", phase_position: 0 };
  fetchMock.mockImplementation(async ({ endpoint }) => {
    if (!endpoint.startsWith("subscriptions/"))
      return { has_distribution: true, allocations: [] };
    reads += 1;
    if (reads === 1) throw { status: 404 };
    return paid;
  });
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, verifyAbsence: true }),
    { wrapper }
  );
  await waitFor(() => expect(result.current.final).toEqual(paid));
  expect(reads).toBe(2);
  expect(result.current.hasNoAllocation).toBe(false);
  expect(result.current.isLoading).toBe(false);
});

it("keeps missing-cutoff absence pending before publication", async () => {
  fetchMock.mockImplementation(async ({ endpoint }) => {
    if (endpoint.startsWith("subscriptions/")) throw { status: 404 };
    return { has_distribution: false, allocations: [] };
  });
  const { result } = renderHook(
    () =>
      useSubscriptionAllocationStatus({ ...baseProps, verifyAbsence: true }),
    { wrapper }
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(result.current.hasNoAllocation).toBe(false);
  expect(result.current.isLoading).toBe(true);
});
it("keeps a phase-less finalized subscription in the pending state", async () => {
  fetchMock.mockResolvedValue({ phase: null, phase_position: -1 });
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus(baseProps),
    { wrapper }
  );
  await waitFor(() =>
    expect(result.current.final).toEqual({
      phase: null,
      phase_position: -1,
    })
  );
  expect(result.current.hasNoAllocation).toBe(false);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it("does not report absent allocation before publication", async () => {
  fetchMock
    .mockRejectedValueOnce({ status: 404 })
    .mockResolvedValueOnce({ has_distribution: false, allocations: [] });
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus(baseProps),
    { wrapper }
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(result.current.hasNoAllocation).toBe(false);
});
it.each([401, 403, 500])(
  "does not turn final-subscription HTTP %s into no allocation",
  async (status) => {
    fetchMock.mockRejectedValue({ status });
    const { result } = renderHook(
      () => useSubscriptionAllocationStatus(baseProps),
      { wrapper }
    );
    await waitFor(() =>
      expect(client.getQueryCache().getAll()[0]?.state.status).toBe("error")
    );
    expect(result.current.hasNoAllocation).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }
);
it("does not report absence if publication lookup fails", async () => {
  fetchMock
    .mockRejectedValueOnce({ status: 404 })
    .mockRejectedValueOnce({ status: 500 });
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus(baseProps),
    { wrapper }
  );
  await waitFor(() =>
    expect(client.getQueryCache().getAll()[1]?.state.status).toBe("error")
  );
  expect(result.current.hasNoAllocation).toBe(false);
});
it.each([0, 12])(
  "does not report absence for an assigned phase, even with position %s",
  async (position) => {
    fetchMock.mockResolvedValue({ phase: "Phase 1", phase_position: position });
    const { result } = renderHook(
      () => useSubscriptionAllocationStatus(baseProps),
      { wrapper }
    );
    await waitFor(() => expect(result.current.final?.phase).toBe("Phase 1"));
    expect(result.current.hasNoAllocation).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  }
);
it.each([
  { subscribed: false, first: true },
  { subscribed: true, first: false },
])("does not query allocation status for an inactive row (%j)", (props) => {
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus({ ...baseProps, ...props }),
    { wrapper }
  );
  expect(result.current.hasNoAllocation).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("does not reuse a previous profile's absence while the new profile loads", async () => {
  fetchMock
    .mockRejectedValueOnce({ status: 404 })
    .mockResolvedValueOnce({ has_distribution: true, allocations: [] });
  const { result, rerender } = renderHook(
    (props) => useSubscriptionAllocationStatus(props),
    { initialProps: baseProps, wrapper }
  );
  await waitFor(() => expect(result.current.hasNoAllocation).toBe(true));
  fetchMock.mockImplementation(() => new Promise(() => undefined));
  rerender({
    ...baseProps,
    profileKey: "0x3333333333333333333333333333333333333333",
  });
  expect(result.current.hasNoAllocation).toBe(false);
});
it("does not confuse wallet allowlist spots with a subscription allocation", async () => {
  fetchMock.mockRejectedValueOnce({ status: 404 }).mockResolvedValueOnce({
    has_distribution: true,
    allocations: [{ phase: "Phase 1", spots_allowlist: 2, spots_airdrop: 0 }],
  });
  const { result } = renderHook(
    () => useSubscriptionAllocationStatus(baseProps),
    { wrapper }
  );
  await waitFor(() => expect(result.current.hasNoAllocation).toBe(true));
});
