/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import type { HeldTokens } from "@/lib/chain-assets/reads";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { ASSETS_ENTRIES } from "@/lib/chain-transactions/do/entries/assets";
import type {
  DoContext,
  DoEntry,
  DoField,
  DoParams,
} from "@/lib/chain-transactions/do/entry";
import { linkParams } from "@/lib/chain-transactions/do/linkParams";
import {
  pickItemsProblems,
  takesFound,
} from "@/lib/chain-transactions/do/pickRules";
import { refusalKey } from "@/lib/chain-transactions/records/index";
import { offeredGroups } from "@/lib/chain-transactions/rows";
import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import type { WalletHoldingRow } from "@/lib/identity-page/walletHoldings";

/**
 * The assets group's /transactions/do screens: burning a token, and
 * burning NFTs. What each reads, what it offers, and the refusals it sees
 * before any draft, in the record's own words for the chain's.
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const word = (byte: string) => `0x${byte.repeat(32)}` as Hex;
const WALLET = `0x${"ab".repeat(20)}` as Hex;
const MEME = word("0a");
const MOSS = word("0b");
const CURRENCY = word("00");

const ctx = (
  wallet: Hex | null = WALLET,
  params: DoParams = {}
): DoContext => ({
  wallet,
  identity: null,
  params,
  signal: new AbortController().signal,
});

const entryOf = (slug: string): DoEntry => {
  const entry = ASSETS_ENTRIES.find((e) => e.slug === slug);
  if (entry === undefined) {
    throw new Error(`no entry ${slug}`);
  }
  return entry;
};

const fieldOf = (entry: DoEntry, name: string): DoField => {
  const field = entry.fields?.[name];
  if (field === undefined) {
    throw new Error(`no field ${name}`);
  }
  return field;
};

const held = (over: Partial<HeldTokens> = {}): HeldTokens => ({
  rows: [
    {
      assetId: CURRENCY,
      amount: 5000n,
      kind: 1,
      symbol: "FAKE6529",
      decimals: 18,
    },
    { assetId: MOSS, amount: 250n, kind: 2, symbol: "MOSS", decimals: 0 },
    { assetId: MEME, amount: 1234n, kind: 2, symbol: "MEME", decimals: 2 },
    { assetId: word("0c"), amount: 0n, kind: 2, symbol: "GONE", decimals: 0 },
  ],
  partial: false,
  ...over,
});

beforeEach(() => {
  get.mockReset();
});

describe("burning a token", () => {
  const burn = entryOf("burn-tokens");

  it("signs ASSET_BURN for the wallet itself, behind a tick, from its row", () => {
    expect(burn.op).toBe("ASSET_BURN");
    expect(burn.actor).toBe("wallet");
    expect(burn.lane).toBeUndefined();
    expect(SIGNED_OPS.ASSET_BURN.lanes).toContain(0);
    expect(burn.confirm).toEqual({
      kind: "tick",
      words: "transactions.do.tokenBurn.confirm",
    });
    const row = offeredGroups(new Set(["ASSET_BURN"]), true)
      .flatMap((g) => g.rows)
      .find((r) => r.op === "ASSET_BURN");
    expect(row?.id).toBe("tokenBurn");
    expect(burn.row).toBe(row?.id);
    expect(row?.where).toEqual({
      kind: "screen",
      href: "/transactions/do/burn-tokens",
    });
    expect(messages["transactions.do.tokenBurn.lede"]).toEqual(
      expect.any(String)
    );
  });

  it("reads what the connected wallet holds, and nothing without one", async () => {
    get.mockResolvedValueOnce([
      { assetId: MEME, amount: "1234", kind: 2, symbol: "MEME", decimals: 2 },
    ]);
    await expect(burn.reads?.(ctx())).resolves.toEqual({
      held: {
        rows: [
          {
            assetId: MEME,
            amount: 1234n,
            kind: 2,
            symbol: "MEME",
            decimals: 2,
          },
        ],
        partial: false,
      },
    });
    expect(get).toHaveBeenCalledWith(
      `/v1/assets/by-wallet/${WALLET}`,
      expect.objectContaining({
        query: expect.objectContaining({ at: "head" }),
      })
    );
    get.mockReset();
    await expect(burn.reads?.(ctx(null))).resolves.toEqual({
      held: "unknown",
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("offers each token an identity made that the wallet holds, by symbol", () => {
    const field = fieldOf(burn, "assetId");
    expect(field.kind).toBe("pick");
    if (field.kind !== "pick") {
      return;
    }
    const items = field.items({ held: held() }, ctx());
    expect(items.map((item) => item.value)).toEqual([MEME, MOSS]);
    expect(items.map((item) => item.key)).toEqual([MEME, MOSS]);
    expect(
      pickItemsProblems(
        items,
        field.many,
        field.fills ?? [],
        takesFound(field, true)
      )
    ).toEqual([]);
    expect(items[0]?.say).toEqual({
      words: "transactions.do.token.pick.held",
      values: { amount: "12.34", symbol: "MEME", id: "0x0a0a…0a0a" },
    });
    expect(items[1]?.unavailable).toBeUndefined();
    expect(field.items({ held: "unknown" }, ctx())).toEqual([]);
    // Whole units: only a token with no decimal places is burned here.
    expect(fieldOf(burn, "amount")).toEqual({
      kind: "amount",
      asset: "assetId",
      decimals: { places: 0 },
      min: 1n,
    });
  });

  it("names the token it burns by symbol and whole ID beside the form, once it can burn it", () => {
    const notes = burn.notes;
    if (notes === undefined) {
      throw new Error("no notes");
    }
    const reads = { held: held() };
    expect(notes({ assetId: MOSS, amount: "25" }, reads, ctx(), {})).toEqual([
      {
        words: "transactions.do.tokenBurn.burns",
        values: {
          amount: { kind: "amount", units: 25n, asset: MOSS, decimals: 0 },
          symbol: "MOSS",
          id: MOSS,
        },
      },
    ]);
    expect(messages["transactions.do.tokenBurn.burns"]).toEqual(
      expect.any(String)
    );
    // No line before a pick, for a token the wallet's tokens don't hold, or
    // for an amount that doesn't read; nor where the guard refuses it.
    for (const body of [
      {},
      { amount: "25" },
      { assetId: word("0f"), amount: "25" },
      { assetId: MOSS },
      { assetId: MOSS, amount: "2.5" },
      { assetId: MOSS, amount: "0" },
      { assetId: MOSS, amount: "251" },
      { assetId: MEME, amount: "25" },
    ]) {
      expect(notes(body, reads, ctx(), {})).toEqual([]);
    }
    expect(
      notes({ assetId: MOSS, amount: "25" }, { held: "unknown" }, ctx(), {})
    ).toEqual([]);
  });

  it("refuses more than the wallet holds, in the record's words", () => {
    const guard = burn.guard;
    if (guard === undefined) {
      throw new Error("no guard");
    }
    const over = refusalKey("ASSET_BURN", { name: "INSUFFICIENT_BALANCE" });
    expect(over).toBe(
      "transactions.records.ASSET_BURN.refused.INSUFFICIENT_BALANCE"
    );
    const reads = { held: held() };
    expect(guard({ assetId: MOSS, amount: 251n }, reads, ctx(), {})).toEqual({
      words: over,
    });
    for (const amount of [250n, "250", 250, "1"]) {
      expect(guard({ assetId: MOSS, amount }, reads, ctx(), {})).toBeNull();
    }
    expect(guard({ assetId: MOSS, amount: "251" }, reads, ctx(), {})).toEqual({
      words: over,
    });
    // Nothing picked or typed yet: the screen asks for the field itself.
    expect(guard({ assetId: MOSS }, reads, ctx(), {})).toBeNull();
    expect(guard({ amount: 1n }, reads, ctx(), {})).toBeNull();
  });

  it("offers a token with decimal places but doesn't burn it here yet", () => {
    const field = fieldOf(burn, "assetId");
    const guard = burn.guard;
    if (field.kind !== "pick" || guard === undefined) {
      throw new Error("no pick or no guard");
    }
    const places = { words: "transactions.do.tokenBurn.places" };
    const items = field.items({ held: held() }, ctx());
    expect(items.map((item) => [item.value, item.unavailable])).toEqual([
      [MEME, places],
      [MOSS, undefined],
    ]);
    const reads = { held: held() };
    // The amount is a whole count of the token's smallest units, so MEME's
    // 12.34 would be typed as 1234: refused whatever the amount, before it.
    for (const body of [
      { assetId: MEME },
      { assetId: MEME, amount: 1n },
      { assetId: MEME, amount: 1234n },
      { assetId: MEME, amount: 1235n },
    ]) {
      expect(guard(body, reads, ctx(), {})).toEqual(places);
    }
    expect(messages["transactions.do.tokenBurn.places"]).toEqual(
      expect.any(String)
    );
    expect(messages["transactions.do.tokenBurn.lede"]).toContain(
      "decimal places"
    );
  });

  it("says when the wallet holds nothing to burn, or the read failed", () => {
    const guard = burn.guard;
    if (guard === undefined) {
      throw new Error("no guard");
    }
    expect(guard({}, { held: "unknown" }, ctx(), {})).toEqual({
      words: "transactions.do.token.heldUnread",
    });
    const none = held({ rows: held().rows.slice(0, 1) });
    expect(guard({}, { held: none }, ctx(), {})).toEqual({
      words: "transactions.do.tokenBurn.pick.none",
    });
    // A full page may leave a token out, so it doesn't say there is none,
    // and the list says it may be short.
    expect(
      guard({}, { held: { ...none, partial: true } }, ctx(), {})
    ).toBeNull();
    const field = fieldOf(burn, "assetId");
    if (field.kind !== "pick") {
      throw new Error("assetId isn't a pick");
    }
    expect(field.notes?.({ held: held({ partial: true }) }, ctx())).toEqual([
      { words: "transactions.do.tokenBurn.pick.more" },
    ]);
    expect(field.notes?.({ held: held() }, ctx())).toEqual([]);
    expect(field.notes?.({ held: "unknown" }, ctx())).toEqual([]);
    for (const key of [
      "transactions.do.token.heldUnread",
      "transactions.do.tokenBurn.pick.none",
      "transactions.do.tokenBurn.pick.more",
      "transactions.do.tokenBurn.confirm",
      "transactions.records.ASSET_BURN.refused.INSUFFICIENT_BALANCE",
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
  });
});

describe("burning NFTs", () => {
  const burn = entryOf("burn-nfts");
  const WORK_A = word("0d");
  const WORK_B = word("0e");

  const holding = (
    workId: Hex,
    classIndex: number,
    over: Partial<WalletHoldingRow> = {}
  ): WalletHoldingRow => ({
    workId,
    classIndex,
    numbered: false,
    quantity: 5n,
    locked: 0n,
    granted: 0n,
    contentVersion: 1,
    ...over,
  });

  // Work A: class 1 with 5 free, class 2 with 7 of which 3 are listed.
  // Work B: a numbered class 1, and a class 3 whose units are all listed.
  const ALL_LISTED = holding(WORK_B, 3, { quantity: 4n, locked: 4n });
  const ROWS = [
    holding(WORK_A, 1),
    holding(WORK_A, 2, { quantity: 7n, locked: 3n }),
    holding(WORK_B, 1, { numbered: true, quantity: 2n, contentVersion: null }),
    ALL_LISTED,
  ];
  const reads = (
    rows: readonly WalletHoldingRow[] = ROWS,
    partial = false
  ) => ({
    held: { rows, partial },
  });

  const pickField = () => {
    const field = fieldOf(burn, "workId");
    if (field.kind !== "pick") {
      throw new Error("workId isn't a pick");
    }
    return field;
  };
  const guardOf = () => {
    const guard = burn.guard;
    if (guard === undefined) {
      throw new Error("no guard");
    }
    return guard;
  };
  const OVER = "transactions.records.NFT_BURN.refused.INSUFFICIENT_HOLDING";

  it("signs NFT_BURN for the wallet itself, behind a tick, from its row", () => {
    expect(burn.op).toBe("NFT_BURN");
    expect(burn.actor).toBe("wallet");
    expect(burn.lane).toBeUndefined();
    expect(SIGNED_OPS.NFT_BURN.lanes).toContain(0);
    expect(burn.confirm).toEqual({
      kind: "tick",
      words: "transactions.do.nftBurn.confirm",
    });
    const row = offeredGroups(new Set(["NFT_BURN"]), true)
      .flatMap((g) => g.rows)
      .find((r) => r.op === "NFT_BURN");
    expect(row?.id).toBe("nftBurn");
    expect(burn.row).toBe(row?.id);
    expect(row?.where).toEqual({
      kind: "screen",
      href: "/transactions/do/burn-nfts",
    });
    expect(pickField().fills).toEqual(["classIndex"]);
    const serial = fieldOf(burn, "serial");
    expect(serial.kind).toBe("fixed");
    if (serial.kind === "fixed") {
      expect(serial.value({}, reads(), ctx())).toBe("0");
    }
    expect(fieldOf(burn, "quantity")).toEqual({ kind: "number", min: 1n });
  });

  it("reads every page of what the connected wallet holds, and nothing without one", async () => {
    get.mockResolvedValueOnce({
      holdings: [
        {
          workId: WORK_A,
          classIndex: 1,
          numbered: false,
          quantity: "5",
          locked: "0",
          granted: "0",
          contentVersion: 1,
        },
      ],
      more: false,
    });
    await expect(burn.reads?.(ctx())).resolves.toEqual({
      held: { rows: [holding(WORK_A, 1)], partial: false },
    });
    expect(get).toHaveBeenCalledWith(
      `/v1/holdings/by-wallet/${WALLET}`,
      expect.objectContaining({
        query: expect.objectContaining({ at: "head" }),
      })
    );
    get.mockReset();
    await expect(burn.reads?.(ctx(null))).resolves.toEqual({
      held: "unknown",
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("keys each class it offers by work and class, and the second class of a work signs the second", () => {
    const field = pickField();
    const items = field.items(reads(), ctx());
    expect(items.map((item) => item.key)).toEqual([
      `${WORK_A}:1`,
      `${WORK_A}:2`,
      `${WORK_B}:1`,
    ]);
    expect(items.map((item) => item.value)).toEqual([WORK_A, WORK_A, WORK_B]);
    expect(field.fills).toEqual(["classIndex"]);
    expect(
      pickItemsProblems(
        items,
        field.many,
        field.fills ?? [],
        takesFound(field, true)
      )
    ).toEqual([]);
    const [first, second] = items;
    expect(first?.key).not.toBe(second?.key);
    expect(second?.sets).toEqual({ classIndex: 2 });
    expect(second?.say).toEqual({
      words: "transactions.do.nftBurn.pick.alike",
      values: { count: "4", class: "2", id: "0x0d0d…0d0d" },
    });
    // The body the second item gives is the second class's: its 4 free
    // units burn, a 5th doesn't, though the first class has 5 free.
    const body = (quantity: bigint) => ({
      workId: second?.value,
      ...second?.sets,
      serial: 0n,
      quantity,
    });
    expect(body(4n)).toMatchObject({ workId: WORK_A, classIndex: 2 });
    expect(guardOf()(body(4n), reads(), ctx(), {})).toBeNull();
    expect(guardOf()(body(5n), reads(), ctx(), {})).toEqual({ words: OVER });
    expect(pickField().items({ held: "unknown" }, ctx())).toEqual([]);
  });

  it("gives the class picked, its serial and the quantity typed in a body the draft request can send as JSON", () => {
    const second = pickField().items(reads(), ctx())[1];
    const serial = fieldOf(burn, "serial");
    expect(serial.kind).toBe("fixed");
    // The body the screen asks for: the work picked, what its item sets,
    // the fixed serial, and the quantity typed, a u64 as a decimal string.
    const body = {
      workId: second?.value,
      ...second?.sets,
      serial: serial.kind === "fixed" ? serial.value({}, reads(), ctx()) : null,
      quantity: "2",
    };
    expect(body).toEqual({
      workId: WORK_A,
      classIndex: 2,
      serial: "0",
      quantity: "2",
    });
    // The gateway is sent the draft request as JSON (gateway.ts bodyOf).
    expect(JSON.parse(JSON.stringify(body))).toEqual(body);
  });

  it("offers a numbered class but refuses it in plain words, and refuses more than is free in the record's words", () => {
    const items = pickField().items(reads(), ctx());
    expect(items[2]?.say.words).toBe("transactions.do.nftBurn.pick.numbered");
    expect(items[2]?.unavailable).toEqual({
      words: "transactions.do.nftBurn.numbered",
    });
    expect(items.slice(0, 2).map((item) => item.unavailable)).toEqual([
      undefined,
      undefined,
    ]);
    const guard = guardOf();
    expect(
      guard(
        { workId: WORK_B, classIndex: 1, serial: 0n, quantity: 1n },
        reads(),
        ctx(),
        {}
      )
    ).toEqual({ words: "transactions.do.nftBurn.numbered" });
    expect(refusalKey("NFT_BURN", { name: "INSUFFICIENT_HOLDING" })).toBe(OVER);
    for (const quantity of [5n, "5", 5, "1"]) {
      expect(
        guard({ workId: WORK_A, classIndex: 1, quantity }, reads(), ctx(), {})
      ).toBeNull();
    }
    const upper = `0x${"0D".repeat(32)}`;
    for (const classIndex of [1, 1n, "1"]) {
      expect(
        guard({ workId: upper, classIndex, quantity: 6n }, reads(), ctx(), {})
      ).toEqual({ words: OVER });
    }
    // Nothing picked or typed yet: the screen asks for the field itself.
    expect(
      guard({ workId: WORK_A, classIndex: 1 }, reads(), ctx(), {})
    ).toBeNull();
    expect(guard({ quantity: 1n }, reads(), ctx(), {})).toBeNull();
  });

  it("names what it burns beside the form, the work by its whole ID, once it can burn it", () => {
    const notes = burn.notes;
    if (notes === undefined) {
      throw new Error("no notes");
    }
    const upper = `0x${"0D".repeat(32)}`;
    expect(
      notes(
        { workId: upper, classIndex: 2, serial: 0n, quantity: 4n },
        reads(),
        ctx(),
        {}
      )
    ).toEqual([
      {
        words: "transactions.do.nftBurn.burns",
        values: { count: "4", class: "2", id: WORK_A },
      },
    ]);
    expect(
      notes({ workId: WORK_A, classIndex: 1, quantity: "1" }, reads(), ctx(), {})
    ).toEqual([
      {
        words: "transactions.do.nftBurn.burnsOne",
        values: { class: "1", id: WORK_A },
      },
    ]);
    // No line before a pick, for a class the wallet can't burn now, for a
    // numbered class, or for a quantity that doesn't read; nor where the
    // guard refuses it.
    for (const body of [
      {},
      { quantity: 1n },
      { workId: WORK_A, classIndex: 1 },
      { workId: WORK_A, classIndex: 3, quantity: 1n },
      { workId: WORK_B, classIndex: 3, quantity: 1n },
      { workId: WORK_B, classIndex: 1, quantity: 1n },
      { workId: WORK_A, classIndex: 2, quantity: "2.5" },
      { workId: WORK_A, classIndex: 2, quantity: 0n },
      { workId: WORK_A, classIndex: 2, quantity: 5n },
    ]) {
      expect(notes(body, reads(), ctx(), {})).toEqual([]);
    }
    expect(
      notes(
        { workId: WORK_A, classIndex: 2, quantity: 1n },
        { held: "unknown" },
        ctx(),
        {}
      )
    ).toEqual([]);
    for (const key of [
      "transactions.do.nftBurn.burns",
      "transactions.do.nftBurn.burnsOne",
    ]) {
      expect(messages[key]).toContain("{class}");
      expect(messages[key]).toContain("{id}");
    }
    expect(messages["transactions.do.nftBurn.burns"]).toContain("{count}");
  });

  it("says when the wallet holds nothing it can burn, or the read failed", () => {
    const guard = guardOf();
    expect(guard({}, { held: "unknown" }, ctx(), {})).toEqual({
      words: "transactions.do.nftBurn.heldUnread",
    });
    const listed = [ALL_LISTED];
    expect(pickField().items(reads(listed), ctx())).toEqual([]);
    expect(guard({}, reads(listed), ctx(), {})).toEqual({
      words: "transactions.do.nftBurn.pick.none",
    });
    // A read cut short may leave a class out, so it doesn't say there is none.
    expect(guard({}, reads(listed, true), ctx(), {})).toBeNull();
    expect(pickField().notes?.(reads(listed, true), ctx())).toEqual([
      { words: "transactions.do.nftBurn.pick.more" },
    ]);
    for (const key of [
      "transactions.do.nftBurn.lede",
      "transactions.do.nftBurn.pick.alike",
      "transactions.do.nftBurn.pick.numbered",
      "transactions.do.nftBurn.pick.numberedOne",
      "transactions.do.nftBurn.pick.none",
      "transactions.do.nftBurn.pick.more",
      "transactions.do.nftBurn.pick.link",
      "transactions.do.nftBurn.pick.linkNone",
      "transactions.do.nftBurn.heldUnread",
      "transactions.do.nftBurn.numbered",
      "transactions.do.nftBurn.confirm",
      "transactions.records.NFT_BURN.refused.NOT_FOUND",
      "transactions.records.NFT_BURN.refused.UNIT_STATE",
      OVER,
    ]) {
      expect(messages[key]).toEqual(expect.any(String));
    }
  });

  it("takes a link's work and class, and lists only what the link names", () => {
    const link = linkParams(burn, [
      ["work", WORK_A],
      ["class", "2"],
      ["other", "dropped"],
    ]);
    expect(link).toEqual({ params: { work: WORK_A, class: "2" } });
    for (const [name, value] of [
      ["work", "0x12"],
      ["class", "0"],
      ["class", "02"],
      ["class", "256"],
    ] as const) {
      expect(linkParams(burn, [[name, value]])).toEqual({
        refused: { words: "transactions.doLink.refused" },
      });
    }
    expect(linkParams(burn, [["class", "255"]])).toEqual({
      params: { class: "255" },
    });
    expect(burn.preset?.({ work: `0x${"0D".repeat(32)}` })).toEqual({
      workId: WORK_A,
    });
    expect(burn.preset?.({})).toEqual({});

    const field = pickField();
    const keys = (params: DoParams) =>
      field.items(reads(), ctx(WALLET, params)).map((item) => item.key);
    expect(keys({ work: WORK_A, class: "2" })).toEqual([`${WORK_A}:2`]);
    expect(keys({ work: WORK_A })).toEqual([`${WORK_A}:1`, `${WORK_A}:2`]);
    expect(keys({ class: "2" })).toHaveLength(3);
    const notes = (params: DoParams) =>
      field.notes?.(reads(), ctx(WALLET, params));
    expect(notes({})).toEqual([]);
    expect(notes({ work: WORK_A })).toEqual([
      { words: "transactions.do.nftBurn.pick.link" },
    ]);
    expect(notes({ work: word("ff") })).toEqual([
      { words: "transactions.do.nftBurn.pick.linkNone" },
    ]);
  });
});
