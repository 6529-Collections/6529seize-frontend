import { createDeferredPromise } from "@/__tests__/utils/deferredPromise";
import { act, render, screen, waitFor } from "@testing-library/react";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import PendingDecisionEntries from "@/components/chain-waves/PendingDecisionEntries";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";
import { formatDate } from "@/i18n/format";
import { pendingEntries } from "@/lib/chain-waves/pendingEntries";

jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "aa".repeat(32) },
}));
const mockRead = jest.fn();
const mockDrop = jest.fn();
const mockInsert = jest.fn();
let mockViewer = "third-party";
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (arg: unknown) => mockRead(arg),
}));
jest.mock("@/services/api/wave-drops-v2-api", () => ({
  fetchDropV2ById: (...args: unknown[]) => mockDrop(...args),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useWaveDiscoveryViewer", () => ({
  useWaveDiscoveryViewer: () => ({ enabled: true, key: mockViewer }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
}));
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => ({ processIncomingDrop: mockInsert }),
}));
jest.mock("@/contexts/wave/hooks/useWaveRealtimeUpdater.helpers", () => ({
  ProcessIncomingDropType: { DROP_INSERT: "DROP_INSERT" },
}));
const id = (byte: string) => "0x" + byte.repeat(32);
const entry = {
  chain_id: id("ab"),
  created_at: 1797000000000,
  competition_id: "decision",
  author_handle: "alice",
  title: "Blue",
  text: "Original submission",
  image_url: null,
};
const block = { wave_id: "wave", root: id("cd"), height: 81, data: [entry] };
const replacement = { ...block, root: id("ef"), data: [] };
function setup() {
  const client = new QueryClient();
  const element = (
    <QueryClientProvider client={client}>
      <PendingDecisionEntries chat waveId="wave" listed={[]} />
    </QueryClientProvider>
  );
  const view = render(element);
  return {
    client,
    refresh: async () => {
      await act(async () => {
        await client.refetchQueries();
      });
    },
    dispose: () => {
      view.unmount();
      client.clear();
    },
  };
}
beforeEach(() => {
  mockRead.mockReset();
  mockInsert.mockReset();
  mockDrop.mockReset();
});

it("hides both weights while paused and checks a fresh block on reconnect", async () => {
  const scored = { ...entry, rating: 9, real_time_rating: 7 };
  mockDrop.mockRejectedValueOnce(new Error("unlisted"));
  mockRead
    .mockResolvedValueOnce({ ...block, data: [scored] })
    .mockResolvedValue(replacement);
  const view = setup();
  const previous = onlineManager.isOnline();
  try {
    expect(
      await screen.findByText("Score 9 · Vote weight 7 · Block 81")
    ).toBeInTheDocument();
    act(() => onlineManager.setOnline(false));
    await view.refresh();
    await waitFor(() => expect(screen.queryByText(/Vote weight/)).toBeNull());
    expect(mockRead).toHaveBeenCalledTimes(1);
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Vote weight/)).toBeNull();
  } finally {
    view.dispose();
    onlineManager.setOnline(previous);
  }
});

it("counts visible previews once and replaces both weights on a new block", async () => {
  const scored = { ...entry, rating: 0, real_time_rating: -1234 };
  mockRead
    .mockResolvedValueOnce({ ...block, data: [scored, scored] })
    .mockResolvedValueOnce({
      ...block,
      root: id("ea"),
      data: [{ ...scored, rating: 82, real_time_rating: 82 }],
    })
    .mockResolvedValueOnce(replacement);
  mockDrop.mockRejectedValueOnce(new Error("unlisted"));
  const view = setup();
  expect(
    await screen.findByRole("heading", {
      name: "In a block · awaiting listing (1)",
    })
  ).toBeVisible();
  expect(
    screen.getByText("Score 0 · Vote weight -1,234 · Block 81")
  ).toBeVisible();
  expect(screen.queryByText(/rank/i)).toBeNull();
  await view.refresh();
  expect(
    await screen.findByText("Score 82 · Vote weight 82 · Block 81")
  ).toBeVisible();
  await view.refresh();
  await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
  view.dispose();
});

it("keeps the last verified block visible until the next snapshot settles", async () => {
  const first = { ...entry, rating: 120, real_time_rating: 120 };
  let resolveRefresh: (data: unknown) => void = () => {
    throw new Error("Refresh was not requested");
  };
  mockRead
    .mockResolvedValueOnce({ ...block, data: [first] })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        })
    )
    .mockRejectedValueOnce({ status: 403 });
  const view = setup();
  const label = "Score 120 · Vote weight 120 · Block 81";
  expect(await screen.findByText(label)).toBeVisible();
  act(() => {
    void view.client.refetchQueries();
  });
  await waitFor(() => expect(view.client.isFetching()).toBe(1));
  expect(screen.getByText(label)).toBeVisible();
  await act(async () => {
    resolveRefresh({ ...block, height: 82, root: id("dd"), data: [first] });
  });
  expect(await screen.findByText(/Block 82/)).toBeVisible();
  expect(screen.queryByText(label)).toBeNull();
  await view.refresh();
  await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
  view.dispose();
});

it.each([
  { rating: 1 },
  { real_time_rating: 2 },
  { rating: 3.2, real_time_rating: 9 },
  { rating: 5, real_time_rating: Number.MAX_SAFE_INTEGER + 1 },
])("hides both weights on an incomplete or invalid pair %#", async (values) => {
  mockRead.mockResolvedValueOnce({ ...block, data: [{ ...entry, ...values }] });
  const view = setup();
  expect(await screen.findByText("Blue")).toBeVisible();
  expect(screen.queryByText(/Score|Vote weight/)).toBeNull();
  view.dispose();
});

it.each(["sender", "third-party"])(
  "shows the actual submission for %s before listing, then retracts it on replacement",
  async (viewer) => {
    mockViewer = viewer;
    mockRead
      .mockResolvedValueOnce(replacement)
      .mockResolvedValueOnce({
        ...block,
        data: [
          {
            ...entry,
            image_url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/blue.webp",
          },
        ],
      })
      .mockResolvedValueOnce(replacement);
    mockDrop.mockRejectedValueOnce(new Error("unlisted"));
    const view = setup();
    await waitFor(() => expect(mockRead).toHaveBeenCalledTimes(1));
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/waves/wave/pending-entries",
        cache: "no-store",
      })
    );
    await view.refresh();
    expect(await screen.findByText("Original submission")).toBeInTheDocument();
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("Blue")).toBeVisible();
    expect(screen.getByAltText("")).toBeInTheDocument();
    const panel = screen.getByRole("region");
    expect(panel).toHaveAccessibleName();
    expect(panel).toHaveAttribute("tabindex", "0");
    panel.focus();
    expect(panel).toHaveFocus();
    const created = new Date(entry.created_at);
    const timestamp = formatDate("en-US", created, {
      dateStyle: "short",
      timeStyle: "short",
    });
    expect(screen.getByText(timestamp)).toHaveAttribute(
      "datetime",
      created.toISOString()
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    await view.refresh();
    await waitFor(() =>
      expect(screen.queryByText("Original submission")).toBeNull()
    );
    expect(mockInsert).not.toHaveBeenCalled();
    view.dispose();
  }
);

it.each([entry.chain_id, null])(
  "recovers exactly one authorized official row when the socket is late (chain_id %s)",
  async (chainId) => {
    mockRead.mockResolvedValueOnce(block).mockResolvedValue(replacement);
    const drop = {
      id: entry.chain_id,
      chain_id: chainId,
      wave: { id: "wave" },
    };
    expect(pendingEntries(block, "wave", "decision", [drop])).toEqual([]);
    mockDrop.mockResolvedValueOnce(drop);
    const view = setup();
    await screen.findByText("Blue");
    await view.refresh();
    await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
    await view.refresh();
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Blue")).toBeNull();
    view.dispose();
  }
);

it.each([
  { id: entry.chain_id, chain_id: id("ce"), wave: { id: "wave" } },
  { id: id("ce"), chain_id: null, wave: { id: "wave" } },
  { id: entry.chain_id, chain_id: null, wave: { id: "other" } },
])("rejects an inconsistent official row %j", async (drop) => {
  mockRead.mockResolvedValueOnce(block).mockResolvedValue(replacement);
  mockDrop.mockResolvedValueOnce(drop);
  const view = setup();
  await screen.findByText("Blue");
  await view.refresh();
  await waitFor(() => expect(mockDrop).toHaveBeenCalledTimes(1));
  expect(mockInsert).not.toHaveBeenCalled();
  view.dispose();
});

it("ignores a late lookup after a pending entry returns and reconciles its next removal once", async () => {
  mockRead
    .mockResolvedValueOnce(block)
    .mockResolvedValueOnce(replacement)
    .mockResolvedValueOnce(block)
    .mockResolvedValue(replacement);
  const drop = {
    id: entry.chain_id,
    chain_id: entry.chain_id,
    wave: { id: "wave" },
  };
  const stale = createDeferredPromise<typeof drop>();
  const current = createDeferredPromise<typeof drop>();
  mockDrop
    .mockReturnValueOnce(stale.promise)
    .mockReturnValueOnce(current.promise);
  const view = setup();
  try {
    await screen.findByText("Blue");
    await view.refresh();
    await waitFor(() =>
      expect(mockDrop).toHaveBeenCalledWith(
        entry.chain_id,
        expect.objectContaining({ aborted: false })
      )
    );
    await view.refresh();
    expect(await screen.findByText("Blue")).toBeVisible();
    expect(mockDrop).toHaveBeenNthCalledWith(
      1,
      entry.chain_id,
      expect.objectContaining({ aborted: true })
    );

    await view.refresh();
    await waitFor(() => expect(mockDrop).toHaveBeenCalledTimes(2));
    await act(async () => stale.resolve(drop));
    expect(mockInsert).not.toHaveBeenCalled();
    await act(async () => current.resolve(drop));
    expect(mockInsert).toHaveBeenCalledWith(drop, "DROP_INSERT", {
      canonicalDrop: drop,
    });
    await view.refresh();
    expect(mockInsert).toHaveBeenCalledTimes(1);
  } finally {
    view.dispose();
  }
});

it("removes previously readable content when access is refused", async () => {
  mockRead
    .mockResolvedValueOnce(block)
    .mockRejectedValueOnce(new Error("unavailable"));
  const view = setup();
  await screen.findByText("Blue");
  await view.refresh();
  await waitFor(() => expect(screen.queryByText("Blue")).toBeNull());
  expect(mockDrop).not.toHaveBeenCalled();
  view.dispose();
});
it("deduplicates by chain ID, keeping a second same-name entry sent 930 seconds later", () => {
  const later = {
    ...entry,
    chain_id: id("ce"),
    created_at: entry.created_at + 930000,
  };
  const page = { ...block, data: [entry, entry, later] };
  expect(pendingEntries(page, "wave")).toEqual([entry, later]);
  expect(
    pendingEntries(page, "wave", "decision", [
      { id: "existing", chain_id: entry.chain_id },
    ])
  ).toEqual([later]);
  expect(pendingEntries(page, "wave", "another")).toEqual([]);
  expect(pendingEntries(page, "another")).toEqual([]);
  expect(pendingEntries({ ...page, root: "invalid" }, "wave")).toEqual([]);
});

it("tracks a completed block in an already-open Wave without a submit callback or finality change", async () => {
  jest.useFakeTimers();
  mockViewer = "observer";
  const before = { ...block, height: 80, root: id("bc"), data: [] };
  let current: typeof block = before;
  mockRead.mockImplementation(async () => current);
  mockDrop.mockRejectedValue(new Error("No official row"));
  const view = setup();
  const stop = followCanonicalDisplay(view.client, async () => ({
    ready: true,
    head: { network: id("aa"), height: current.height, root: current.root },
    finalized: { height: 76, root: id("cc") },
  }));
  const advance = async (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  try {
    await advance(2100);
    const reads = mockRead.mock.calls.length;
    await advance(2000);
    expect(mockRead).toHaveBeenCalledTimes(reads);
    expect(screen.queryByText("Blue")).toBeNull();
    current = block;
    await advance(2000);
    expect(screen.getAllByText("Blue")).toHaveLength(1);
    current = replacement;
    await advance(2000);
    expect(screen.queryByText("Blue")).toBeNull();
    expect(mockInsert).not.toHaveBeenCalled();
  } finally {
    stop?.();
    view.dispose();
    jest.useRealTimers();
  }
});

it("withdraws the preview when only site visibility changes", async () => {
  jest.useFakeTimers();
  mockRead
    .mockResolvedValueOnce(block)
    .mockResolvedValue({ ...block, data: [] });
  mockDrop.mockRejectedValue(new Error("unlisted"));
  const view = setup();
  try {
    expect(await screen.findByText("Blue")).toBeVisible();
    await act(() => jest.advanceTimersByTimeAsync(10_050));
    await waitFor(() => expect(screen.queryByText("Blue")).toBeNull());
    await act(() => jest.advanceTimersByTimeAsync(20_000));
    expect(mockRead).toHaveBeenCalledTimes(2);
  } finally {
    view.dispose();
    jest.useRealTimers();
  }
});

it("does not keep polling a denied pending list", async () => {
  jest.useFakeTimers();
  mockRead.mockResolvedValueOnce(block).mockRejectedValue({ status: 403 });
  const view = setup();
  const stop = followCanonicalDisplay(view.client, async () => ({
    ready: true,
    head: { network: id("aa"), height: block.height, root: block.root },
    finalized: { height: 80 },
  }));
  try {
    expect(await screen.findByText("Blue")).toBeVisible();
    await act(() => jest.advanceTimersByTimeAsync(32_100));
    expect(screen.queryByText("Blue")).toBeNull();
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({ errorMode: "structured" })
    );
  } finally {
    stop?.();
    view.dispose();
    jest.useRealTimers();
  }
});
