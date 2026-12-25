import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useDropDetailMetadata } from "@/components/waves/drop/useDropDetailMetadata";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { refreshEditedDrop } from "@/hooks/competitions/refreshEditedDrop";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));
jest.mock("@/services/api/competitions-api", () => ({
  invalidateCompetitionAuthors: jest.fn(),
}));

const oldMedia = {
  data_key: "additional_media",
  data_value: '{"preview_image":"old.png"}',
};
const newMedia = {
  data_key: "additional_media",
  data_value: '{"preview_image":"new.png"}',
};
const before = [
  oldMedia,
  { data_key: "title", data_value: "Old title" },
  { data_key: "trait_palette", data_value: "Old" },
];
const after = [
  newMedia,
  { data_key: "title", data_value: "New title" },
  { data_key: "trait_palette", data_value: "New" },
];
let server = before;

beforeEach(() => {
  server = before;
  jest
    .mocked(commonApiFetch)
    .mockImplementation(
      async () => server.map((item) => ({ ...item })) as never
    );
});

// The real metadata hook and fetcher (its priority merge) on a real client:
// the host drop still holds its pre-edit priority fields after the edit.
it.each([
  ["a list drop with priority fields only", [oldMedia]],
  ["a details drop with hydrated metadata", before],
])(
  "keeps the saved metadata for %s after the refresh settles",
  async (_label, hostMetadata) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result } = renderHook(
      () => useDropDetailMetadata({ id: "drop-1", metadata: hostMetadata }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      }
    );
    await waitFor(() => expect(result.current.metadata).toEqual(before));
    // The edit commits; the saved drop came back with priority fields only.
    server = after;
    await act(async () => {
      await refreshEditedDrop(
        client,
        "wave",
        { entryId: "entry-1", dropId: "drop-1" },
        { id: "drop-1", metadata: [newMedia] } as unknown as ApiDrop
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.metadata).toEqual(after);
    expect(
      client.getQueryData([
        QueryKey.DROP,
        { drop_id: "drop-1", view: "metadata" },
      ])
    ).toEqual(after);
  }
);

it("writes the saved drop into the cached leaderboard at once", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const leaderboardKey = [QueryKey.DROPS_LEADERBOARD, { waveId: "wave" }];
  const cached = {
    id: "drop-1",
    title: "Harbor at Dusk",
    parts: [{ part_id: 1, content: "Boats coming home.", media: [] }],
    raters_count: 3,
    rank: 2,
    metadata: [],
  };
  client.setQueryData(leaderboardKey, {
    pages: [{ drops: [cached] }],
    pageParams: [null],
  });
  server = after;
  await refreshEditedDrop(
    client,
    "wave",
    { entryId: "entry-1", dropId: "drop-1" },
    {
      id: "drop-1",
      title: "Harbor at Dusk",
      parts: [{ part_id: 1, content: "Harbor lights on.", media: [] }],
      raters_count: 0,
      metadata: [newMedia],
    } as unknown as ApiDrop
  );
  const page = client.getQueryData<{
    pages: { drops: (typeof cached)[] }[];
  }>(leaderboardKey);
  const drop = page?.pages[0]?.drops[0];
  expect(drop?.parts[0]?.content).toBe("Harbor lights on.");
  expect(drop?.raters_count).toBe(0);
  // Leaderboard-only fields the saved read lacks are kept.
  expect(drop?.rank).toBe(2);
});
