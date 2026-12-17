import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import CompletedWaveNotice from "@/components/chain-waves/CompletedWaveNotice";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";

const key = (byte: string) => "0x" + byte.repeat(32);
const id = key("ab");
const root = key("bc");
const status = (branch: string) => ({
  ready: true,
  head: { network: key("aa"), height: 101, root: branch },
  finalized: { height: 100 },
});
const snapshot = {
  wave_id: id,
  chain_id: id,
  height: 101,
  root,
  site_state: "CREATING",
  policy_version: 2,
  raw_name: "UNPUBLISHED",
  photo: "PRIVATE URL",
};
const mockRead = jest.fn();
const mockStatus = jest.fn();
let mockViewer = "visitor";
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "aa".repeat(32) },
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (arg: unknown) => mockRead(arg),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGateway: { getStatus: () => mockStatus() },
}));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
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

async function findNotice() {
  const notice = screen.getByRole("status");
  await waitFor(() => expect(notice).not.toBeEmptyDOMElement());
  return notice;
}

function expectNoNotice() {
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(screen.queryByText(id)).toBeNull();
  expect(screen.getByText("Ordinary site response")).toBeInTheDocument();
}

function setup(missing = true) {
  const client = new QueryClient();
  const refresh = jest.fn().mockResolvedValue(null);
  const element = () => (
    <QueryClientProvider client={client}>
      <CompletedWaveNotice
        waveId={missing ? id : "site"}
        chainId={id}
        missing={missing}
        fallback="Ordinary site response"
        refresh={refresh}
      />
    </QueryClientProvider>
  );
  const view = render(element());
  return {
    client,
    refresh,
    switchViewer() {
      mockViewer = "another";
      view.rerender(element());
    },
    async read() {
      await act(async () => {
        await client.refetchQueries();
      });
    },
    close() {
      view.unmount();
      client.clear();
    },
  };
}
beforeEach(() => {
  mockViewer = "visitor";
  mockRead.mockReset();
  mockStatus.mockReset().mockResolvedValue(status(root));
});
it.each(["visitor", "creator"])(
  "shows verified facts only for a %s, refreshes the site row once",
  async (viewer) => {
    mockViewer = viewer;
    mockRead
      .mockResolvedValueOnce(snapshot)
      .mockResolvedValue({ ...snapshot, site_state: "CURRENT" });
    const view = setup();
    const statusNode = screen.getByRole("status");
    expectNoNotice();
    expect(await findNotice()).toBe(statusNode);
    expect(statusNode).toHaveTextContent("block 101");
    expect(statusNode).not.toHaveTextContent(id);
    expect(screen.getByText(id)).toBeVisible();
    expect(screen.queryByText(/UNPUBLISHED|PRIVATE URL/)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(mockRead).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "v2/waves/" + id + "/completed",
        cache: "no-store",
      })
    );
    await view.read();
    await waitFor(() => expect(view.refresh).toHaveBeenCalledTimes(1));
    expectNoNotice();
    expect(screen.getByRole("status")).toBe(statusNode);
    view.close();
  }
);
it("keeps published settings until a revised site read is authorized", async () => {
  const revision = { ...snapshot, wave_id: "site", site_state: "UPDATING" };
  mockRead
    .mockResolvedValueOnce(revision)
    .mockResolvedValue({ ...revision, site_state: "CURRENT" });
  const view = setup(false);
  expect(await findNotice()).toHaveTextContent("version 2");
  expect(screen.queryByText(/UNPUBLISHED/)).toBeNull();
  await view.read();
  await waitFor(() => expect(view.refresh).toHaveBeenCalledTimes(1));
  expectNoNotice();
  await view.read();
  expect(view.refresh).toHaveBeenCalledTimes(1);
  view.close();
});
it.each([
  { root: key("ac") },
  { height: 102 },
  { chain_id: key("ba") },
  { wave_id: "other" },
  { site_state: "INVALID" },
  { policy_version: -1 },
])("withdraws stale metadata on mismatch %j", async (mismatch) => {
  mockRead
    .mockResolvedValueOnce(snapshot)
    .mockResolvedValue({ ...snapshot, ...mismatch });
  const view = setup();
  await findNotice();
  await view.read();
  await waitFor(expectNoNotice);
  expect(view.refresh).not.toHaveBeenCalled();
  view.close();
});
it.each([404, 503])(
  "clears the receipt on %i, even with previous data cached",
  async (code) => {
    mockRead
      .mockResolvedValueOnce(snapshot)
      .mockRejectedValue({ status: code });
    const view = setup();
    await findNotice();
    await view.read();
    await waitFor(expectNoNotice);
    expect(view.refresh).not.toHaveBeenCalled();
    view.close();
  }
);
it("never carries a receipt into a different viewer", async () => {
  mockRead.mockResolvedValueOnce(snapshot).mockRejectedValue({ status: 404 });
  const view = setup();
  await findNotice();
  view.switchViewer();
  expectNoNotice();
  expect(view.refresh).not.toHaveBeenCalled();
  view.close();
});
it("observes a new Wave and a replacement without finality or a sender callback", async () => {
  jest.useFakeTimers();
  let branch = key("cd");
  mockRead.mockImplementation(async () => (branch === root ? snapshot : null));
  const view = setup();
  const stop = followCanonicalDisplay(view.client, async () => status(branch));
  const tick = async () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(2100);
    });
  try {
    await tick();
    expectNoNotice();
    branch = root;
    await tick();
    expect(screen.getByText(id)).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("block 101");
    branch = key("db");
    await tick();
    expectNoNotice();
    expect(view.refresh).not.toHaveBeenCalled();
  } finally {
    stop?.();
    view.close();
    jest.useRealTimers();
  }
});

const uuid = "00000000-0000-4000-8000-000000000529";
const picture = `https://d3lqz0a4bldqgf.cloudfront.net/waves/author_${uuid}/${uuid}.webp`;
it("shows only the public name as text and the validated Wave upload, then clears both on replacement", async () => {
  mockRead
    .mockResolvedValueOnce({ ...snapshot, name: "<b>North</b>", picture })
    .mockResolvedValue({ ...snapshot, root: key("ca") });
  const view = setup();
  const notice = await findNotice();
  expect(notice).toHaveTextContent("<b>North</b>");
  expect(notice.querySelector("b")).toBeNull();
  expect(notice.querySelector("img")).toHaveAttribute("src", picture);
  await view.read();
  await waitFor(expectNoNotice);
  view.close();
});
it.each([
  picture + "?private=1",
  picture + "#part",
  picture.replace("d3lqz0a4bldqgf.cloudfront.net", "other.example"),
  picture.replace(".webp", ".svg"),
  picture.replace("/waves/", "/drops/"),
  "invalid",
])("keeps the receipt without a refused picture %s", async (url) => {
  mockRead.mockResolvedValue({
    ...snapshot,
    name: "x".repeat(251),
    picture: url,
  });
  const view = setup();
  const notice = await findNotice();
  expect(screen.getByText(id)).toBeVisible();
  expect(notice).not.toHaveTextContent(id);
  expect(notice).not.toHaveTextContent("xx");
  expect(notice.querySelector("img")).toBeNull();
  view.close();
});

it("withdraws the preview when only site visibility changes", async () => {
  jest.useFakeTimers();
  mockRead
    .mockResolvedValueOnce({ ...snapshot, name: "Withdrawn" })
    .mockRejectedValue(new Error("withdrawn"));
  const view = setup();
  try {
    expect(await screen.findByText("Withdrawn")).toBeVisible();
    await act(() => jest.advanceTimersByTimeAsync(10_050));
    await waitFor(() => expect(screen.queryByText("Withdrawn")).toBeNull());
    expect(mockRead).toHaveBeenCalledTimes(2);
  } finally {
    view.close();
    jest.useRealTimers();
  }
});

it.each([401, 403, 404])(
  "stops rechecking status %i until the head changes",
  async (code) => {
    jest.useFakeTimers();
    let branch = root;
    mockRead
      .mockResolvedValueOnce(snapshot)
      .mockRejectedValue({ status: code });
    const view = setup();
    const stop = followCanonicalDisplay(view.client, async () =>
      status(branch)
    );
    try {
      expect(await findNotice()).toBeVisible();
      await act(() => jest.advanceTimersByTimeAsync(32_100));
      expectNoNotice();
      expect(mockRead).toHaveBeenCalledTimes(2);
      expect(mockRead).toHaveBeenCalledWith(
        expect.objectContaining({ errorMode: "structured" })
      );
      branch = key("ad");
      mockStatus.mockResolvedValue(status(branch));
      mockRead.mockResolvedValue({ ...snapshot, root: branch });
      await act(() => jest.advanceTimersByTimeAsync(2100));
      expect(screen.getByRole("status")).toHaveTextContent("block 101");
      expect(screen.getByRole("status")).toBeVisible();
      expect(mockRead).toHaveBeenCalledTimes(3);
    } finally {
      stop?.();
      view.close();
      jest.useRealTimers();
    }
  }
);

it("recovers a transient failure at the same head", async () => {
  jest.useFakeTimers();
  mockRead
    .mockResolvedValueOnce(snapshot)
    .mockRejectedValueOnce({ status: 503 })
    .mockResolvedValue(snapshot);
  const view = setup();
  const stop = followCanonicalDisplay(view.client, async () => status(root));
  try {
    await act(() => jest.advanceTimersByTimeAsync(4_100));
    expect(mockRead).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("status")).toHaveTextContent("block 101");
    expect(screen.getByRole("status")).toBeVisible();
  } finally {
    stop?.();
    view.close();
    jest.useRealTimers();
  }
});
