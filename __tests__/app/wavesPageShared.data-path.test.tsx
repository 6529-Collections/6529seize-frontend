jest.mock("@/app/waves/public-wave-drop.server", () => ({
  fetchPublicWaveDrop: jest.fn().mockResolvedValue(null),
}));
import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";

import { renderWavesPageContent } from "@/app/waves/waves-page.shared";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { getWaveQueryKey } from "@/services/api/wave-query";

const mockTraceServerRouteData = jest.fn(
  async (_options: unknown, task: () => Promise<unknown> | unknown) => task()
);
const mockFetchServerWaveFeedSeed = jest.fn();
const mockFetchPublicWaveFeed = jest.fn();

jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("@/helpers/server.app.helpers", () => ({
  getAppCommonHeaders: jest.fn(),
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));
jest.mock("@/app/waves/wave-feed-seed.server", () => ({
  fetchServerWaveFeedSeed: (...args: unknown[]) =>
    mockFetchServerWaveFeedSeed(...args),
}));
jest.mock("@/app/waves/public-wave-feed.server", () => ({
  fetchPublicWaveFeed: (...args: unknown[]) => mockFetchPublicWaveFeed(...args),
}));
jest.mock("@/components/waves/WaveServerFeedSeed", () => ({
  __esModule: true,
  default: ({ wave }: { wave: ApiWave }) => (
    <div data-testid="wave-server-feed-seed" data-wave-id={wave.id} />
  ),
  WaveServerFeedSeedGate: ({ children }: any) => (
    <div data-testid="wave-server-feed-gate">{children}</div>
  ),
}));
jest.mock("@/utils/monitoring/serverRouteTelemetry", () => ({
  getServerRouteAuthCohort: jest.fn((headers: Record<string, string>) =>
    headers["Authorization"] ? "authenticated" : "anonymous"
  ),
  SERVER_ROUTE_SPAN_NAMES: {
    wavesIndexDataPath: "waves.index.server_data",
    wavesMetadataFetch: "waves.metadata.fetch",
  },
  traceServerRouteData: (
    options: unknown,
    task: () => Promise<unknown> | unknown
  ) => mockTraceServerRouteData(options, task),
}));
jest.mock("@/app/waves/page.client", () => ({
  __esModule: true,
  default: () => <div data-testid="waves-page-client" />,
}));
jest.mock("@/lib/structured-data/waves", () => ({
  buildWavePageJsonLd: jest.fn(() => ({})),
  buildWavesIndexPageJsonLd: jest.fn(() => ({})),
}));

const wave = {
  id: "wave-detail-data-path",
  name: "Data Path Wave",
  author: {},
  chat: { scope: { group: { is_direct_message: false } } },
} as ApiWave;

describe("renderWavesPageContent data paths", () => {
  let prefetchQuery: jest.SpyInstance;
  let prefetchInfiniteQuery: jest.SpyInstance;
  let setQueryData: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    mockTraceServerRouteData.mockImplementation(
      async (_options: unknown, task: () => Promise<unknown> | unknown) =>
        task()
    );
    (getAppCommonHeaders as jest.Mock).mockResolvedValue({
      Authorization: "Bearer token",
    });
    mockFetchServerWaveFeedSeed.mockResolvedValue({
      ok: false,
      waveId: wave.id,
    });
    mockFetchPublicWaveFeed.mockResolvedValue({
      ok: false,
      waveId: wave.id,
    });
    prefetchQuery = jest.spyOn(QueryClient.prototype, "prefetchQuery");
    prefetchInfiniteQuery = jest.spyOn(
      QueryClient.prototype,
      "prefetchInfiniteQuery"
    );
    setQueryData = jest.spyOn(QueryClient.prototype, "setQueryData");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("does not block the /waves index on any server data query", async () => {
    await renderWavesPageContent({ waveId: null, searchParams: {} });

    expect(getAppCommonHeaders).not.toHaveBeenCalled();
    expect(commonApiFetch).not.toHaveBeenCalled();
    expect(setQueryData).not.toHaveBeenCalled();
    expect(prefetchQuery).not.toHaveBeenCalled();
    expect(prefetchInfiniteQuery).not.toHaveBeenCalled();
    expect(mockTraceServerRouteData).toHaveBeenCalledWith(
      {
        name: "waves.index.server_data",
        routeFamily: "/waves",
        dataPath: "none",
        apiRequestCount: 0,
      },
      expect.any(Function)
    );
  });

  it("sends reaction counts to the browser without the reactors", async () => {
    const reactors = Array.from({ length: 73 }, (_, id) => ({ id: `${id}` }));
    jest.mocked(commonApiFetch).mockResolvedValue({
      ...wave,
      description_drop: {
        id: "description",
        reactions: [{ reaction: ":+1:", profiles: reactors }],
      },
    });

    await renderWavesPageContent({ waveId: wave.id, searchParams: {} });

    expect(setQueryData).toHaveBeenCalledWith(
      getWaveQueryKey(wave.id),
      expect.objectContaining({
        description_drop: {
          id: "description",
          reactions: [{ reaction: ":+1:", count: 73, profiles: [] }],
        },
      })
    );
  });

  it("hydrates only the mounted wave metadata query for /waves/{waveId}", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(wave);

    const rendered = await renderWavesPageContent({
      waveId: wave.id,
      searchParams: {},
    });
    render(rendered);

    expect(commonApiFetch).toHaveBeenCalledTimes(1);
    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: `waves/${wave.id}`,
      headers: { Authorization: "Bearer token" },
    });
    expect(getWaveQueryKey(wave.id)).toEqual(["WAVE", { wave_id: wave.id }]);
    expect(setQueryData).toHaveBeenCalledWith(getWaveQueryKey(wave.id), wave);
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledTimes(1);
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer token" },
      routeFamily: "/waves/[wave]",
      waveId: wave.id,
    });
    expect(prefetchQuery).not.toHaveBeenCalled();
    expect(prefetchInfiniteQuery).not.toHaveBeenCalled();
    expect(
      within(screen.getByTestId("wave-server-feed-gate")).getByTestId(
        "waves-page-client"
      )
    ).toBeInTheDocument();
    expect(screen.getByTestId("wave-server-feed-seed")).toHaveAttribute(
      "data-wave-id",
      wave.id
    );
    expect(mockTraceServerRouteData).toHaveBeenCalledWith(
      {
        name: "waves.metadata.fetch",
        routeFamily: "/waves/[wave]",
        dataPath: "wave_metadata",
        apiRequestCount: 1,
        authCohort: "authenticated",
      },
      expect.any(Function)
    );
  });

  it("keeps the Wave detail preview available without authentication", async () => {
    (getAppCommonHeaders as jest.Mock).mockResolvedValue({});
    (commonApiFetch as jest.Mock).mockResolvedValue(wave);

    await renderWavesPageContent({
      waveId: wave.id,
      searchParams: {},
    });

    expect(commonApiFetch).toHaveBeenCalledWith({
      endpoint: `waves/${wave.id}`,
      headers: {},
    });
    expect(setQueryData).toHaveBeenCalledWith(getWaveQueryKey(wave.id), wave);
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledWith({
      headers: {},
      page: expect.any(Promise),
      routeFamily: "/waves/[wave]",
      waveId: wave.id,
    });
    expect(prefetchQuery).not.toHaveBeenCalled();
    expect(prefetchInfiniteQuery).not.toHaveBeenCalled();
  });

  it("reads the feed once for a signed-out reader", async () => {
    (getAppCommonHeaders as jest.Mock).mockResolvedValue({});
    const page = { wave: { id: wave.id }, drops: [] };
    (commonApiFetch as jest.Mock).mockImplementation(
      async ({ endpoint }: { endpoint: string }) =>
        endpoint.endsWith("/drops") ? page : wave
    );

    await renderWavesPageContent({ waveId: wave.id, searchParams: {} });

    const feedReads = (commonApiFetch as jest.Mock).mock.calls.filter(
      ([request]) => request.endpoint === `v2/waves/${wave.id}/drops`
    );
    expect(feedReads).toHaveLength(1);
    expect(feedReads[0]?.[0]).toMatchObject({ headers: {} });
    const seedPage = mockFetchServerWaveFeedSeed.mock.calls[0]?.[0].page;
    expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(wave.id, seedPage);
    await expect(seedPage).resolves.toBe(page);
  });

  it("never builds the public preview from a signed-in reader's feed", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(wave);

    await renderWavesPageContent({ waveId: wave.id, searchParams: {} });

    expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(wave.id, undefined);
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer token" },
      routeFamily: "/waves/[wave]",
      waveId: wave.id,
    });
    expect(commonApiFetch).toHaveBeenCalledTimes(1);
  });

  it("uses the messages route family for an accessible DM feed", async () => {
    const directMessageWave = {
      ...wave,
      chat: { scope: { group: { is_direct_message: true } } },
    } as ApiWave;
    (commonApiFetch as jest.Mock).mockResolvedValue(directMessageWave);

    await renderWavesPageContent({
      waveId: directMessageWave.id,
      searchParams: {},
      routeContext: "messages",
    });

    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer token" },
      routeFamily: "/messages/[wave]",
      waveId: directMessageWave.id,
    });
  });

  it("starts the feed for an accessible group wave only after metadata visibility is known", async () => {
    const groupWave = {
      ...wave,
      visibility: { scope: { group: { id: "visible-group" } } },
    } as ApiWave;
    (commonApiFetch as jest.Mock).mockResolvedValue(groupWave);

    await renderWavesPageContent({
      waveId: groupWave.id,
      searchParams: {},
    });

    expect(setQueryData).toHaveBeenCalledWith(
      getWaveQueryKey(groupWave.id),
      groupWave
    );
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledTimes(1);
    expect(
      (commonApiFetch as jest.Mock).mock.invocationCallOrder[0]
    ).toBeLessThan(mockFetchServerWaveFeedSeed.mock.invocationCallOrder[0]!);
  });

  it("preserves the Wave route fallback when metadata loading fails", async () => {
    const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
    const fetchError = new Error("wave failed");
    const tracedTaskErrors: unknown[] = [];
    mockTraceServerRouteData.mockImplementation(
      async (_options: unknown, task: () => Promise<unknown> | unknown) => {
        try {
          return await task();
        } catch (error) {
          tracedTaskErrors.push(error);
          throw error;
        }
      }
    );
    (commonApiFetch as jest.Mock).mockRejectedValue(fetchError);

    await expect(
      renderWavesPageContent({
        waveId: "wave-failure-data-path",
        searchParams: { serialNo: "42" },
      })
    ).resolves.toBeDefined();

    expect(setQueryData).not.toHaveBeenCalled();
    expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
    expect(prefetchQuery).not.toHaveBeenCalled();
    expect(prefetchInfiniteQuery).not.toHaveBeenCalled();
    expect(tracedTaskErrors).toEqual([fetchError]);
    expect(warning).toHaveBeenCalledWith("Failed to fetch wave", {
      waveId: "wave-failure-data-path",
      error: fetchError,
    });
    warning.mockRestore();
  });

  it("starts the feed only after authoritative metadata access succeeds and does not await it", async () => {
    let resolveMetadata: ((value: ApiWave) => void) | undefined;
    let resolveFeed:
      | ((value: { ok: false; waveId: string }) => void)
      | undefined;
    (commonApiFetch as jest.Mock).mockReturnValue(
      new Promise<ApiWave>((resolve) => {
        resolveMetadata = resolve;
      })
    );
    mockFetchServerWaveFeedSeed.mockReturnValue(
      new Promise((resolve) => {
        resolveFeed = resolve;
      })
    );

    const renderPromise = renderWavesPageContent({
      waveId: wave.id,
      searchParams: {},
    });

    await waitFor(() => expect(commonApiFetch).toHaveBeenCalledTimes(1));
    expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();

    resolveMetadata?.(wave);
    const rendered = await renderPromise;

    expect(rendered).toBeDefined();
    expect(mockFetchServerWaveFeedSeed).toHaveBeenCalledTimes(1);
    resolveFeed?.({ ok: false, waveId: wave.id });
    await Promise.resolve();
  });

  it("reuses the browser feed without a competing server seed during client navigation", async () => {
    const publicWave = { ...wave, visibility: { scope: { group: null } } };
    (commonApiFetch as jest.Mock).mockResolvedValue(publicWave);
    mockFetchPublicWaveFeed.mockReturnValue(new Promise(() => {}));

    const rendered = await renderWavesPageContent({
      waveId: publicWave.id,
      searchParams: { tab: "chat", competition: "selected" },
      includePublicPreview: false,
      includeServerFeedSeed: false,
    });

    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
    expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("wave-server-feed-gate")
    ).not.toBeInTheDocument();
    render(rendered);
    expect(screen.getByTestId("waves-page-client")).toBeInTheDocument();
  });
});
