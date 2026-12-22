import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ApiSubwavesSort } from "@/generated/models/ApiSubwavesSort";
import { fetchWaveSubwavesPage } from "@/services/api/waves-v2-api";
import {
  fetchAllWaveSubwaves,
  getWaveSubwavesQueryKey,
  getWaveSubwavesQueryOptions,
  useWaveSubwavesMap,
} from "@/hooks/useWaveSubwaves";
import type { SidebarWave } from "@/types/waves.types";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(() => "en-US"),
}));

jest.mock("@/services/api/waves-v2-api", () => ({
  fetchWaveSubwavesPage: jest.fn(),
}));

const fetchWaveSubwavesPageMock = fetchWaveSubwavesPage as jest.MockedFunction<
  typeof fetchWaveSubwavesPage
>;

const createSubwave = ({
  id,
  createdAt = 0,
  latestDropTimestamp = null,
  muted = false,
  name = id,
}: {
  readonly id: string;
  readonly createdAt?: number | undefined;
  readonly latestDropTimestamp?: number | null | undefined;
  readonly muted?: boolean | undefined;
  readonly name?: string | undefined;
}) =>
  ({
    id,
    name,
    createdAt,
    latestDropTimestamp,
    muted,
  }) as SidebarWave;

describe("fetchAllWaveSubwaves", () => {
  beforeEach(() => {
    fetchWaveSubwavesPageMock.mockReset();
  });

  it("loads every page and returns subwaves by latest activity", async () => {
    fetchWaveSubwavesPageMock
      .mockResolvedValueOnce({
        waves: [
          createSubwave({
            id: "child-1",
            latestDropTimestamp: 100,
          }),
        ],
        page: 1,
        next: true,
      })
      .mockResolvedValueOnce({
        waves: [
          createSubwave({
            id: "child-2",
            latestDropTimestamp: 300,
          }),
        ],
        page: 2,
        next: false,
      });

    const subwaves = await fetchAllWaveSubwaves({
      parentWaveId: "parent-wave",
      pageSize: 100,
      sort: ApiSubwavesSort.CreatedAt,
    });

    expect(fetchWaveSubwavesPageMock).toHaveBeenCalledTimes(2);
    expect(fetchWaveSubwavesPageMock).toHaveBeenNthCalledWith(1, {
      parentWaveId: "parent-wave",
      page: 1,
      pageSize: 100,
      sort: ApiSubwavesSort.CreatedAt,
    });
    expect(fetchWaveSubwavesPageMock).toHaveBeenNthCalledWith(2, {
      parentWaveId: "parent-wave",
      page: 2,
      pageSize: 100,
      sort: ApiSubwavesSort.CreatedAt,
    });
    expect(subwaves.map((wave) => wave.id)).toEqual(["child-2", "child-1"]);
  });

  it("falls back to newest created time when subwaves have no drops", async () => {
    fetchWaveSubwavesPageMock.mockResolvedValueOnce({
      waves: [
        createSubwave({
          id: "older-empty-child",
          createdAt: 100,
        }),
        createSubwave({
          id: "newer-empty-child",
          createdAt: 300,
        }),
      ],
      page: 1,
      next: false,
    });

    const subwaves = await fetchAllWaveSubwaves({
      parentWaveId: "parent-wave",
    });

    expect(subwaves.map((wave) => wave.id)).toEqual([
      "newer-empty-child",
      "older-empty-child",
    ]);
  });

  it("returns muted subwaves after unmuted ones, newest activity first in each group", async () => {
    fetchWaveSubwavesPageMock.mockResolvedValueOnce({
      waves: [
        createSubwave({
          id: "muted-newest",
          latestDropTimestamp: 400,
          muted: true,
        }),
        createSubwave({
          id: "unmuted-older",
          latestDropTimestamp: 100,
        }),
        createSubwave({
          id: "muted-older",
          latestDropTimestamp: 50,
          muted: true,
        }),
        createSubwave({
          id: "unmuted-newer",
          latestDropTimestamp: 300,
        }),
      ],
      page: 1,
      next: false,
    });

    const subwaves = await fetchAllWaveSubwaves({
      parentWaveId: "parent-wave",
    });

    expect(subwaves.map((wave) => wave.id)).toEqual([
      "unmuted-newer",
      "unmuted-older",
      "muted-newest",
      "muted-older",
    ]);
  });

  it("stops after the first page when there is no next page", async () => {
    fetchWaveSubwavesPageMock.mockResolvedValueOnce({
      waves: [createSubwave({ id: "child-1" })],
      page: 1,
      next: false,
    });

    const subwaves = await fetchAllWaveSubwaves({
      parentWaveId: "parent-wave",
    });

    expect(fetchWaveSubwavesPageMock).toHaveBeenCalledTimes(1);
    expect(fetchWaveSubwavesPageMock).toHaveBeenCalledWith({
      parentWaveId: "parent-wave",
      page: 1,
      pageSize: 100,
      sort: ApiSubwavesSort.CreatedAt,
    });
    expect(subwaves.map((wave) => wave.id)).toEqual(["child-1"]);
  });
});

it("reorders cached name ties for display without changing the cache or fetching again", () => {
  const client = new QueryClient();
  const key = getWaveSubwavesQueryKey("parent-wave");
  const waves = [
    createSubwave({ id: "a", name: "ñaa" }),
    createSubwave({ id: "b", name: "nzo" }),
  ];
  client.setQueryData(key, waves);
  fetchWaveSubwavesPageMock.mockClear();
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  const { result, rerender } = renderHook(
    () => useWaveSubwavesMap({ parentWaveIds: ["parent-wave"] }),
    {
      wrapper: ({ children }: { readonly children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    }
  );
  const ids = () => result.current.subwaves.map((wave) => wave.id);
  expect(ids()).toEqual(["a", "b"]);
  jest.mocked(useBrowserLocale).mockReturnValue("es-ES");
  rerender();
  expect(ids()).toEqual(["b", "a"]);
  expect(client.getQueryData(key)).toBe(waves);
  expect(waves.map((wave) => wave.id)).toEqual(["a", "b"]);
  expect(fetchWaveSubwavesPageMock).not.toHaveBeenCalled();
});

describe("subwave query keys", () => {
  it("includes normalized viewer identity when present", () => {
    expect(getWaveSubwavesQueryKey("parent-wave", " 0xABC:Primary ")).toEqual([
      "WAVE_SUBWAVES",
      {
        parent_wave_id: "parent-wave",
        page: 1,
        page_size: 100,
        sort: ApiSubwavesSort.CreatedAt,
        viewer_identity: "0xabc:primary",
      },
    ]);
  });

  it("omits viewer identity when no viewer is available", () => {
    const queryOptions = getWaveSubwavesQueryOptions("parent-wave", null);

    expect(queryOptions.queryKey).toEqual([
      "WAVE_SUBWAVES",
      {
        parent_wave_id: "parent-wave",
        page: 1,
        page_size: 100,
        sort: ApiSubwavesSort.CreatedAt,
      },
    ]);
  });
});
