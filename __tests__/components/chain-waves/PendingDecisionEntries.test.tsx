import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PendingDecisionEntries from "@/components/chain-waves/PendingDecisionEntries";
import { pendingEntries } from "@/lib/chain-waves/pendingEntries";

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

it.each(["sender", "third-party"])(
  "shows the actual submission for %s before listing, then retracts it on replacement",
  async (viewer) => {
    mockViewer = viewer;
    mockRead
      .mockResolvedValueOnce(replacement)
      .mockResolvedValueOnce(block)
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

it("recovers exactly one authorized official row when the socket is late", async () => {
  mockRead.mockResolvedValueOnce(block).mockResolvedValue(replacement);
  const drop = {
    id: entry.chain_id,
    chain_id: entry.chain_id,
    wave: { id: "wave" },
  };
  mockDrop.mockResolvedValueOnce(drop);
  const view = setup();
  await screen.findByText("Blue");
  await view.refresh();
  await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
  await view.refresh();
  expect(mockInsert).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Blue")).toBeNull();
  view.dispose();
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
