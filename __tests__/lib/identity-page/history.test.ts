import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  historyId,
  historyView,
  readHistory,
} from "@/lib/identity-page/history";

jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => "0x" + "cc".repeat(32),
}));
const id = (byte: string): Hex => `0x${byte.repeat(32)}`;
const network = id("cc"),
  principal = id("11"),
  other = id("22");
const wallet = `0x${"af".repeat(20)}`;
const read = { network, height: 90000 };
const rating = (tx: Hex, value: string, received = false) => ({
  id: tx,
  via: [principal, wallet],
  name: "RATING_SET",
  opType: 1793,
  opVersion: 1,
  state: "final",
  result: { ok: true },
  block: { height: 51380, time: 1796202000000, final: true },
  principal: received ? other : principal,
  op: {
    targetKind: "1",
    target: received ? principal : other,
    matter: "1",
    categoryName: "Art",
    value,
  },
});
const edit = rating(id("ab"), "50000");
function response(transactions: readonly unknown[], next: Hex | null = null) {
  return {
    read,
    next,
    data: {
      principalId: principal,
      wallets: [wallet],
      transactions,
      more: !!next,
      complete: true,
      ratingsReceivedFrom: null,
    },
  };
}
const get = jest.spyOn(chainGateway, "getIdentityHistory");
beforeEach(() => get.mockReset());
afterAll(() => get.mockRestore());

it("merges wallet overlap by transaction ID and retains both edits of one rating", async () => {
  const before = rating(id("cd"), "40000");
  const incoming = rating(id("bb"), "69420", true);
  const latest = response([incoming, edit], edit.id);
  get
    .mockResolvedValueOnce(latest)
    .mockResolvedValueOnce(response([{ ...edit, id: id("AB") }, before]));
  const first = await readHistory(principal, null);
  const second = await readHistory(principal, first.next);
  expect(get).toHaveBeenNthCalledWith(
    2,
    principal,
    edit.id,
    read.height,
    undefined
  );
  const view = historyView([first, second]);
  expect(
    view.rows.map((r) => [r.id, r.direction, r.source.body?.["value"]])
  ).toEqual([
    [incoming.id, "received", "69420"],
    [edit.id, "given", "50000"],
    [before.id, "given", "40000"],
  ]);
  expect(view).toMatchObject({ partial: false, next: null });
});

it.each([null, "garbage", "0x12", id("00"), "../../other"])(
  "rejects a missing or invalid identifier %s",
  (value) => {
    expect(historyId(value)).toBeNull();
  }
);
it("rejects another identity's page, another network and a changed snapshot", async () => {
  const page = response([edit]);
  get
    .mockResolvedValueOnce({
      ...page,
      data: { ...page.data, principalId: other },
    })
    .mockResolvedValueOnce({ ...page, read: { ...read, network: id("ff") } })
    .mockResolvedValueOnce(page);
  await expect(readHistory(principal, null)).rejects.toThrow();
  await expect(readHistory(principal, null)).rejects.toThrow();
  await expect(
    readHistory(principal, { network, after: id("aa"), height: 89999 })
  ).rejects.toThrow();
});
it("omits unrelated transactions, invalid IDs and ratings for a previous identity of a current wallet", async () => {
  const previous = {
    ...edit,
    via: [wallet],
    principal: other,
    op: { ...edit.op, target: id("33") },
  };
  get.mockResolvedValueOnce(
    response([
      previous,
      { ...edit, via: [other] },
      { ...edit, id: "bad" },
      null,
    ])
  );
  expect(await readHistory(principal, null)).toMatchObject({
    rows: [],
    partial: true,
  });
});
it("distinguishes failed, unsettled and unknown outcomes from a final rating", async () => {
  get.mockResolvedValueOnce(
    response([
      { ...edit, result: { ok: false } },
      { ...edit, state: "in_block" },
      { ...edit, result: null },
      { ...edit, block: { ...edit.block, final: false } },
      edit,
    ])
  );
  const page = await readHistory(principal, null);
  expect(page.rows.map((row) => row.state)).toEqual([
    "failed",
    "pending",
    "unknown",
    "pending",
    "final",
  ]);
});
it("carries incomplete coverage and the latest cutoff through an empty final page", async () => {
  const page = response([edit], edit.id);
  get.mockResolvedValueOnce({
    ...page,
    data: { ...page.data, ratingsReceivedFrom: 20, complete: false },
  });
  const last = response([]);
  get.mockResolvedValueOnce({
    ...last,
    data: { ...last.data, ratingsReceivedFrom: 10 },
  });
  const first = await readHistory(principal, null);
  expect(
    historyView([first, await readHistory(principal, first.next)])
  ).toMatchObject({ from: 20, partial: true, next: null });
});
it("does not infer completeness from null ratingsReceivedFrom or more=false", async () => {
  const page = response([]);
  get.mockResolvedValueOnce({
    ...page,
    data: { ...page.data, complete: false },
  });
  expect(await readHistory(principal, null)).toMatchObject({
    partial: true,
    next: null,
    rows: [],
  });
});
it("stops on broken and repeating cursors without claiming all rows were read", async () => {
  get
    .mockResolvedValueOnce(response([edit], id("dd")))
    .mockResolvedValueOnce(response([edit], edit.id));
  expect(await readHistory(principal, null)).toMatchObject({
    partial: true,
    next: null,
  });
  const first = await readHistory(principal, null);
  expect(historyView([first, first])).toMatchObject({
    partial: true,
    next: null,
    rows: [{ id: edit.id }],
  });
});

it("matches mixed-case public principals and targets", async () => {
  const owner = id("af");
  const outgoing = { ...edit, principal: id("AF"), via: [owner] };
  const incoming = {
    ...rating(id("dd"), "100", true),
    via: [owner],
    op: { ...edit.op, target: id("AF") },
  };
  const page = response([outgoing, incoming]);
  get.mockResolvedValueOnce({
    ...page,
    data: { ...page.data, principalId: id("AF") },
  });
  expect(
    (await readHistory(owner, null)).rows.map((row) => row.direction)
  ).toEqual(["given", "received"]);
});

it("rejects a rating between two other identities even when via names the page", async () => {
  const wrong = {
    ...edit,
    principal: other,
    via: [principal],
    op: { ...edit.op, target: id("ee") },
  };
  get.mockResolvedValueOnce(response([wrong]));
  expect(await readHistory(principal, null)).toMatchObject({
    partial: true,
    rows: [],
  });
});

it("keeps a record link when the node has not decoded a body", async () => {
  get.mockResolvedValueOnce(
    response([{ ...edit, op: null, principal: other }])
  );
  const page = await readHistory(principal, null);
  expect(page.rows).toMatchObject([
    { id: edit.id, direction: null, source: { body: null } },
  ]);
});

it("stops on an empty page with a cursor and reports partial coverage", async () => {
  get.mockResolvedValueOnce(response([], edit.id));
  expect(await readHistory(principal, null)).toMatchObject({
    partial: true,
    next: null,
    rows: [],
  });
});

it.each([
  "RATING_SET",
  "PTDH_RATE",
  "IDENTITY_CREATE",
  "IDENTITY_EDIT",
  "PTDH_GRANT",
])("shows a successful %s before finality", async (name) => {
  const row = {
    ...rating(id("ee"), "50", true),
    name,
    state: "in_block",
    block: { ...edit.block, final: false },
  };
  get.mockResolvedValueOnce(response([row]));
  const { rows } = await readHistory(principal, null);
  expect(rows[0]).toMatchObject({
    state: "in_block",
    direction: ["RATING_SET", "PTDH_RATE"].includes(name) ? "received" : null,
  });
});
it("rejects a replaced index at the same height even when the wallet read is unchanged", async () => {
  const first = response([edit], edit.id);
  const page = (root: Hex) => ({
    ...first,
    data: { ...first.data, asOf: { height: 90000, root } },
  });
  get
    .mockResolvedValueOnce(page(id("ee")))
    .mockResolvedValueOnce(page(id("ff")));
  const { next } = await readHistory(principal, null);
  await expect(readHistory(principal, next)).rejects.toThrow(
    "changed while paging"
  );
});

it.each([
  { root: id("ab"), height: 90000 },
  { height: 90001 },
  { height: 89999 },
  { height: 90000, root: null },
])(
  "rejects a completed profile with an inconsistent index %#",
  async (asOf) => {
    const stamp = { ...read, root: id("99") };
    const page = response([edit]);
    get.mockResolvedValue({
      ...page,
      read: stamp,
      data: { ...page.data, asOf },
    });
    await expect(
      readHistory(principal, null, undefined, stamp)
    ).rejects.toThrow("History index");
  }
);
it("checks the read root even on older gateways with a height-only index", async () => {
  const stamp = { ...read, root: id("99") };
  const page = response([edit]);
  get.mockResolvedValue({
    ...page,
    read: stamp,
    data: { ...page.data, asOf: { height: 90000 } },
  });
  await expect(
    readHistory(principal, null, undefined, stamp)
  ).resolves.toMatchObject({ rows: [{ id: edit.id }] });
  await expect(
    readHistory(principal, null, undefined, { ...stamp, root: id("98") })
  ).rejects.toThrow("different blocks");
});
