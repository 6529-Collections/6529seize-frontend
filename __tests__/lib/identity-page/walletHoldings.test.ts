import type { Hex } from "viem";

import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  readHoldingRows,
  type WalletHoldingRow,
} from "@/lib/identity-page/walletHoldings";

jest.mock("@/lib/chain-identity/gateway", () => ({
  chainGatewayGet: jest.fn(),
}));

const get = jest.mocked(chainGatewayGet);

/** A made-up wallet, in mixed case: the read asks for it in lower case. */
const WALLET = "0x51A7e3C09b2d4F6a8E1c3B5d7F9a2C4e6B8d0F13";
const work = (byte: string): Hex => `0x${byte.repeat(32)}`;

/** A holdings row as the gateway gives it, with `over` changed. */
const row = (over: Record<string, unknown> = {}) => ({
  workId: work("a1"),
  classIndex: 1,
  numbered: false,
  quantity: "5",
  locked: "0",
  granted: "0",
  primaryQty: "0",
  openReceipts: 0,
  avgAcquiredMs: 1796000000000,
  ...over,
});

/** A page that says there are more, from `next`. */
const page = (holdings: unknown[], next: string) => ({
  holdings,
  more: true,
  next,
});

/** The last page. */
const last = (holdings: unknown[]) => ({ holdings, more: false, next: null });

/**
 * Answers the holdings read with `answers`, keyed by the `after` asked: a
 * page, an error to throw, or null for a page that answers nothing. A page
 * not listed is not found, as the gateway answers it: null where the read
 * takes a 404 as null, else the refusal.
 */
function pages(answers: Record<string, unknown>) {
  get.mockImplementation(async (path: string, options) => {
    if (!path.startsWith("/v1/holdings/by-wallet/")) {
      throw new Error(`No answer for ${path}`);
    }
    const after =
      (options?.query as { after?: string } | undefined)?.after ?? "";
    const answer = answers[after];
    if (answer instanceof Error) {
      throw answer;
    }
    if (answer === undefined) {
      if (options?.nullOn404 === true) {
        return null as never;
      }
      throw Object.assign(new Error("The gateway refused the request (404)."), {
        status: 404,
      });
    }
    return answer as never;
  });
}

const asked = () =>
  get.mock.calls.map(([path, options]) => ({ path, query: options?.query }));

beforeEach(() => {
  get.mockReset();
});

/**
 * `value` read as the only row of a one-page read: the row as checked, or
 * "unknown" where it doesn't fit.
 */
async function oneRow(
  value: unknown
): Promise<WalletHoldingRow | "unknown" | undefined> {
  pages({ "": last([value]) });
  const read = await readHoldingRows(WALLET);
  return read === "unknown" ? read : read.rows[0];
}

describe("a wallet's holdings row, checked", () => {
  it("gives its fields, the work ID in lower case and its counts as whole numbers", async () => {
    expect(
      await oneRow(
        row({
          workId: work("AB"),
          classIndex: 255,
          quantity: "18446744073709551615",
          locked: "2",
          granted: "1",
          contentVersion: 3,
        })
      )
    ).toEqual({
      workId: work("ab"),
      classIndex: 255,
      numbered: false,
      quantity: 18446744073709551615n,
      locked: 2n,
      granted: 1n,
      contentVersion: 3,
    });
  });

  it("gives no content version where the 6529 chain gives none, and none on a numbered row", async () => {
    expect(await oneRow(row())).toMatchObject({ contentVersion: null });
    expect(await oneRow(row({ contentVersion: null }))).toMatchObject({
      contentVersion: null,
    });
    expect(
      await oneRow(row({ numbered: true, contentVersion: null }))
    ).toMatchObject({ numbered: true, contentVersion: null });
  });

  it.each([
    ["no work ID", { workId: undefined }],
    ["a work ID one byte short", { workId: `0x${"a1".repeat(31)}` }],
    ["class 0", { classIndex: 0 }],
    ["class 256", { classIndex: 256 }],
    ["a class that isn't whole", { classIndex: 1.5 }],
    ["a class as text", { classIndex: "1" }],
    ["numbered as text", { numbered: "false" }],
    ["a quantity as a number", { quantity: 5 }],
    ["a quantity past 64 bits", { quantity: "18446744073709551616" }],
    ["a negative locked count", { locked: "-1" }],
    ["no locked count", { locked: undefined }],
    ["no granted count", { granted: undefined }],
    ["a granted count that isn't whole", { granted: "1.5" }],
    ["content version 0", { contentVersion: 0 }],
    ["a content version as text", { contentVersion: "2" }],
    [
      "a content version on a numbered row",
      { numbered: true, contentVersion: 2 },
    ],
  ])("refuses a row with %s", async (_, over) => {
    expect(await oneRow(row(over))).toBe("unknown");
  });

  it.each([[null], ["a row"], [[row()]]])("refuses %p", async (value) => {
    expect(await oneRow(value)).toBe("unknown");
  });
});

describe("a wallet's holdings rows", () => {
  it("reads every page from the one before's next, and checks every row", async () => {
    pages({
      "": page([row()], "page-2"),
      "page-2": last([
        row({ classIndex: 2, numbered: true, quantity: "3", locked: "1" }),
      ]),
    });

    const read = await readHoldingRows(WALLET);

    // Two classes of one work are two rows.
    const rows: WalletHoldingRow[] = [
      {
        workId: work("a1"),
        classIndex: 1,
        numbered: false,
        quantity: 5n,
        locked: 0n,
        granted: 0n,
        contentVersion: null,
      },
      {
        workId: work("a1"),
        classIndex: 2,
        numbered: true,
        quantity: 3n,
        locked: 1n,
        granted: 0n,
        contentVersion: null,
      },
    ];
    expect(read).toEqual({ rows, partial: false });
    const path = `/v1/holdings/by-wallet/${WALLET.toLowerCase()}`;
    expect(asked()).toEqual([
      { path, query: { at: "head", limit: 1000, after: undefined } },
      { path, query: { at: "head", limit: 1000, after: "page-2" } },
    ]);
  });

  it("reads on past pages with no rows that still say there are more", async () => {
    // The gateway ends a page after 10,000 records read, so a page can hold
    // none of this wallet's rows.
    pages({
      "": page([], "page-2"),
      "page-2": page([], "page-3"),
      "page-3": last([row({ quantity: "7" })]),
    });

    const read = await readHoldingRows(WALLET);

    expect(read).toMatchObject({
      rows: [{ quantity: 7n }],
      partial: false,
    });
    expect(asked()).toHaveLength(3);
  });

  it("gives no rows, in full, for a wallet whose first page isn't found", async () => {
    pages({});

    expect(await readHoldingRows(WALLET)).toEqual({
      rows: [],
      partial: false,
    });
    expect(asked()).toHaveLength(1);
  });

  it("stops at 20 pages and gives the rows read, marked partial", async () => {
    pages(
      Object.fromEntries(
        Array.from({ length: 25 }, (_, i) => [
          i === 0 ? "" : String(i),
          page([row({ classIndex: i + 1 })], String(i + 1)),
        ])
      )
    );

    const read = await readHoldingRows(WALLET);

    expect(read).not.toBe("unknown");
    expect(read === "unknown" ? null : read.partial).toBe(true);
    expect(read === "unknown" ? null : read.rows).toHaveLength(20);
    expect(asked()).toHaveLength(20);
  });

  it("gives unknown when any row on any page doesn't fit", async () => {
    pages({
      "": page([row()], "page-2"),
      "page-2": last([row({ classIndex: 2 }), row({ granted: undefined })]),
    });

    expect(await readHoldingRows(WALLET)).toBe("unknown");
  });

  it.each([
    ["omits holdings", { "page-2": { more: false } }],
    ["omits more", { "page-2": { holdings: [] } }],
    ["has a nonboolean more", { "page-2": { holdings: [], more: 0 } }],
    ["has no holdings array", { "page-2": { holdings: {}, more: false } }],
    ["fails", { "page-2": new Error("The gateway did not answer.") }],
    ["isn't found", {}],
    ["answers nothing", { "page-2": null }],
    [
      "gives no next page",
      { "page-2": { holdings: [], more: true, next: null } },
    ],
    ["gives the same next page again", { "page-2": page([], "page-2") }],
  ])(
    "gives unknown, not part of the rows, when a later page %s",
    async (_, second) => {
      pages({ "": page([row()], "page-2"), ...second });

      await expect(readHoldingRows(WALLET)).resolves.toBe("unknown");
    }
  );

  it("gives unknown, without asking, for a wallet that isn't an address", async () => {
    expect(await readHoldingRows("0x51a7e3")).toBe("unknown");
    expect(get).not.toHaveBeenCalled();
  });
});
