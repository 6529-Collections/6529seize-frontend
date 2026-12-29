/** @jest-environment node */
import { GET } from "@/app/museum/network/alexandria/updates.json/route";

const sha = "a".repeat(40);
const date = "2026-12-29T22:03:55Z";
const commit = {
  message: "Measure public inventories\n\nAdditional details",
  committer: { date },
};

afterEach(() => {
  jest.restoreAllMocks();
});

it("shows only the public main branch title, timestamp and commit ID", async () => {
  const fetchHistory = jest
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(Response.json([{ sha, commit, author: "unused" }]));
  const history = await GET();
  expect(fetchHistory).toHaveBeenCalledWith(
    "https://api.github.com/repos/6529-Collections/alexandria/commits?sha=main&per_page=5",
    expect.objectContaining({ redirect: "error" })
  );
  expect(await history.json()).toEqual([
    { sha, date, title: "Measure public inventories" },
  ]);
});

it.each([
  Response.json([{ sha: "../invalid", commit }]),
  Response.json([]),
  new Response(null, { status: 429 }),
])("keeps invalid or unavailable history out of the feed", async (upstream) => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(upstream);
  const history = await GET();
  expect(history.status).toBe(503);
  expect(history.headers.get("Cache-Control")).toBe("no-store");
  expect(await history.json()).toEqual([]);
});
