/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import {
  address,
  bool,
  bytes,
  bytes32,
  i64,
  list,
  optional,
  set,
  string,
  struct,
  u16,
  u32,
  u64,
  u128,
  u8,
  type CeType,
} from "@/lib/chain/codec/schema";
import type { DoField, DoPickItem } from "@/lib/chain-transactions/do/entry";
import {
  bodyOf,
  type AccountAnswer,
  type Typed,
  type ValueContext,
} from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";
import { docCid } from "@/lib/chain-waves/docs";

/**
 * Reading a /transactions/do body from what was typed (fieldValues.ts):
 * every kind of field writes the value its codec type takes, or says in
 * words what is wrong; a pick's items are told apart by their keys, never
 * by their values, and the body gets what the item picked sets.
 */

const CURRENCY: Hex = `0x${"0e".repeat(32)}`;
const WALLET = "0x1111111111111111111111111111111111111111";
const ID: Hex = `0x${"ab".repeat(32)}`;

const leaf = (
  name: string,
  type: CeType,
  how: DoField,
  optional = false
): FormField => ({
  name,
  path: name,
  type,
  how,
  label: `transactions.fields.${name}` as MessageKey,
  optional,
});

const ctxWith = (
  over: Partial<ValueContext> = {},
  answers: Readonly<Record<string, AccountAnswer>> = {}
): ValueContext => ({
  currency: CURRENCY,
  lookup: (text) => answers[text],
  picks: () => [],
  ...over,
});

const read = (
  fields: readonly FormField[],
  typed: Readonly<Record<string, Typed>>,
  ctx: ValueContext = ctxWith()
) => bodyOf(fields, typed, ctx);

describe("bodyOf: leaf kinds", () => {
  it("writes small integers as numbers and wide ones as digits", () => {
    const fields = [
      leaf("small", u32, { kind: "number" }),
      leaf("wide", u64, { kind: "number" }),
      leaf("signed", i64, { kind: "number" }),
    ];
    const reading = read(fields, {
      small: "1,024",
      wide: "18446744073709551615",
      signed: "-5",
    });
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual({
      small: 1024,
      wide: "18446744073709551615",
      signed: "-5",
    });
  });

  it("takes commas that group digits in threes, and refuses a comma anywhere else", () => {
    const fields = [leaf("n", u32, { kind: "number" })];
    expect(read(fields, { n: "1,024" }).body).toEqual({ n: 1024 });
    for (const typed of ["1,5", "10,00", "1,0000", ",100", "100,"]) {
      expect(read(fields, { n: typed }).problems.get("n")?.words).toBe(
        "transactions.doScreen.problem.whole"
      );
    }
    const signed = [leaf("s", i64, { kind: "number" })];
    expect(read(signed, { s: "-1,000" }).body).toEqual({ s: "-1000" });
    expect(read(signed, { s: "-1,00" }).problems.get("s")?.words).toBe(
      "transactions.doScreen.problem.whole"
    );
  });

  it("says a number is out of the field's range in words", () => {
    const fields = [leaf("n", u8, { kind: "number", min: 1n, max: 64n })];
    expect(read(fields, { n: "0" }).problems.get("n")).toEqual({
      words: "transactions.doScreen.problem.atLeast",
      values: { min: "1" },
    });
    expect(read(fields, { n: "65" }).problems.get("n")).toEqual({
      words: "transactions.doScreen.problem.atMost",
      values: { max: "64" },
    });
    expect(read(fields, { n: "1.5" }).problems.get("n")?.words).toBe(
      "transactions.doScreen.problem.whole"
    );
  });

  it("reads an amount of the currency in base units and says limits in $fake6529", () => {
    const fields = [leaf("amount", u128, { kind: "amount", min: 10n ** 18n })];
    expect(read(fields, { amount: "2.5" }).body).toEqual({
      amount: "2500000000000000000",
    });
    expect(read(fields, { amount: "0.5" }).problems.get("amount")).toEqual({
      words: "transactions.doScreen.problem.atLeast",
      values: { min: "1 $fake6529" },
    });
  });

  it("reads an amount of another asset as whole units, once the asset is read", () => {
    const units = { places: 0 };
    const fields = [
      leaf("count", u64, { kind: "amount", asset: "assetId", decimals: units }),
      leaf("assetId", bytes32, { kind: "wallet" }),
    ];
    // The asset isn't typed yet: the amount waits.
    expect(read(fields, { count: "3" }).waiting).toEqual(["count"]);
    const tokenWallet = "0x0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f0f";
    const reading = read(fields, { count: "3", assetId: tokenWallet });
    expect(reading.body["count"]).toBe("3");
  });

  it("reads an amount at the places the entry gives as a number, with no other field", () => {
    const fields = [
      leaf("cap", u64, { kind: "amount", decimals: { places: 6 }, min: 1n }),
    ];
    // Places given as a number read no body field, so nothing waits.
    const reading = read(fields, { cap: "1.5" });
    expect(reading.waiting).toEqual([]);
    expect(reading.body).toEqual({ cap: "1500000" });
    expect(read(fields, { cap: "0.0000001" }).problems.get("cap")).toEqual({
      words: "transactions.doScreen.problem.places",
      values: { places: 6 },
    });
  });

  it("says too many places in the asset's own places, past 18 too", () => {
    const nineteen = `1.${"1".repeat(19)}`;
    const six = [leaf("cap", u64, { kind: "amount", decimals: { places: 6 } })];
    expect(read(six, { cap: nineteen }).problems.get("cap")).toEqual({
      words: "transactions.doScreen.problem.places",
      values: { places: 6 },
    });
    const whole = [
      leaf("count", u64, { kind: "amount", decimals: { places: 0 } }),
    ];
    expect(read(whole, { count: nineteen }).problems.get("count")).toEqual({
      words: "transactions.doScreen.problem.whole",
    });
    const fake6529 = [leaf("amount", u128, { kind: "amount" })];
    expect(read(fake6529, { amount: nineteen }).problems.get("amount")).toEqual(
      {
        words: "transactions.doScreen.problem.places",
        values: { places: 18 },
      }
    );
  });

  it("waits for the field that gives an amount's places to hold 0 to 18", () => {
    const fields = [
      leaf("cap", u64, { kind: "amount", decimals: { field: "places" } }),
      leaf("places", u8, { kind: "number" }),
    ];
    expect(read(fields, { cap: "1.5" }).waiting).toEqual(["cap"]);
    expect(read(fields, { cap: "1.5", places: "19" }).waiting).toEqual(["cap"]);
    const reading = read(fields, { cap: "1.5", places: "2" });
    expect(reading.waiting).toEqual([]);
    expect(reading.body).toEqual({ cap: "150", places: 2 });
  });

  it("writes a token's limits in its own units, never in $fake6529", () => {
    const fields = [
      leaf("cap", u64, {
        kind: "amount",
        decimals: { places: 6 },
        min: 2_000_000n,
      }),
    ];
    expect(read(fields, { cap: "1" }).problems.get("cap")).toEqual({
      words: "transactions.doScreen.problem.atLeast",
      values: { min: "2" },
    });
  });

  it("reads an amount of an asset that is the currency at 18 places, whatever places the entry gives", () => {
    const fields = [
      leaf("amount", u128, {
        kind: "amount",
        asset: "assetId",
        decimals: { places: 0 },
        min: 10n ** 18n,
      }),
      leaf("assetId", bytes32, { kind: "word" }),
    ];
    const reading = read(fields, { amount: "5", assetId: CURRENCY });
    expect(reading.body["amount"]).toBe("5000000000000000000");
    expect(
      read(fields, { amount: "2.5", assetId: CURRENCY }).body["amount"]
    ).toBe("2500000000000000000");
    expect(
      read(fields, { amount: "0.5", assetId: CURRENCY }).problems.get("amount")
    ).toEqual({
      words: "transactions.doScreen.problem.atLeast",
      values: { min: "1 $fake6529" },
    });
  });

  it("reads dates as UTC days, seconds and milliseconds", () => {
    const fields = [
      leaf("day", u32, { kind: "day" }),
      leaf("s", u64, { kind: "timeS" }),
      leaf("ms", u64, { kind: "timeMs" }),
    ];
    const reading = read(fields, {
      day: "2026-12-13",
      s: "2026-12-13T01:30",
      ms: "2026-12-13T01:30:15",
    });
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual({
      day: Date.UTC(2026, 11, 13) / 86_400_000,
      s: String(Date.UTC(2026, 11, 13, 1, 30) / 1000),
      ms: String(Date.UTC(2026, 11, 13, 1, 30, 15)),
    });
    expect(read(fields, { day: "2026-02-30" }).problems.get("day")?.words).toBe(
      "transactions.doScreen.problem.date"
    );
    expect(read(fields, { s: "2026-12-13" }).problems.get("s")?.words).toBe(
      "transactions.doScreen.problem.dateTime"
    );
  });

  it("writes a wallet as its address, or its word in a 32-byte field", () => {
    const fields = [
      leaf("to", address, { kind: "wallet" }),
      leaf("word", bytes32, { kind: "wallet" }),
    ];
    expect(read(fields, { to: WALLET, word: WALLET }).body).toEqual({
      to: WALLET,
      word: `0x${"0".repeat(24)}${WALLET.slice(2)}`,
    });
    expect(read(fields, { to: "0x12" }).problems.get("to")?.words).toBe(
      "transactions.doScreen.problem.wallet"
    );
  });

  it("writes an identity by handle once it is looked up, and waits until then", () => {
    const fields = [leaf("who", bytes32, { kind: "identity" })];
    expect(read(fields, { who: "@punk" }).waiting).toEqual(["who"]);
    const found = read(
      fields,
      { who: "@punk" },
      ctxWith(
        {},
        {
          "@punk": {
            handle: {
              principalId: ID,
              kind: "identity",
              status: "active",
              handle: "punk",
              anchor: ID,
              primary: WALLET as Hex,
              wallets: [WALLET as Hex],
              profile: null,
            },
          },
        }
      )
    );
    expect(found.body).toEqual({ who: ID });
    const none = read(
      fields,
      { who: "@nobody" },
      ctxWith({}, { "@nobody": { handle: null } })
    );
    expect(none.problems.get("who")).toEqual({
      words: "transactions.send.to.noHandle",
      values: { handle: "@nobody" },
    });
  });

  it("looks up T- for an identity without changing ordinary handle fields", () => {
    const fields = [
      leaf("who", bytes32, { kind: "identity" }),
      leaf("handle", string(15), { kind: "handle" }),
    ];
    const who = "@t-northlight";
    const reading = read(
      fields,
      { who, handle: who },
      ctxWith({}, { [who]: { handle: null } })
    );
    expect(reading.problems.get("who")).toEqual({
      words: "transactions.send.to.noHandle",
      values: { handle: "@T-northlight" },
    });
    expect(reading.problems.get("handle")?.words).toBe(
      "transactions.doScreen.problem.handle"
    );
  });

  it("writes a tick as 1 or 0, or a boolean for a bool", () => {
    const fields = [
      leaf("flag", u8, { kind: "yesNo" }),
      leaf("on", bool, { kind: "yesNo" }),
    ];
    expect(read(fields, { flag: true, on: false }).body).toEqual({
      flag: 1,
      on: false,
    });
  });

  it("refuses text longer than its field holds, in UTF-8 bytes", () => {
    const fields = [leaf("name", string(4), { kind: "text" })];
    expect(read(fields, { name: "abcd" }).body).toEqual({ name: "abcd" });
    expect(read(fields, { name: "abcé" }).problems.get("name")).toEqual({
      words: "transactions.doScreen.problem.tooLong",
      values: { max: 4 },
    });
  });

  it("keeps a text's spaces as typed, and reads only spaces as nothing typed", () => {
    const fields = [
      leaf("note", string(32), { kind: "text" }),
      leaf("handle", string(15), { kind: "handle" }),
    ];
    const reading = read(fields, { note: " a  note ", handle: " north_1 " });
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual({ note: " a  note ", handle: "north_1" });
    expect(read(fields, { note: "   ", handle: "  " }).empty).toEqual([
      "note",
      "handle",
    ]);
  });

  it("names a document by its fingerprint and keeps its bytes for the store", () => {
    const fields = [leaf("doc", bytes(64), { kind: "document" })];
    const docBytes = new TextEncoder().encode("hello");
    const reading = read(fields, { doc: { name: null, bytes: docBytes } });
    expect(reading.body).toEqual({ doc: docCid(docBytes) });
    expect(reading.docs).toEqual([docBytes]);
    expect(read(fields, { doc: { kept: "0x1234" } }).body).toEqual({
      doc: "0x1234",
    });
  });

  it("writes kinds of transaction as their codes, sorted, without repeats", () => {
    const fields = [leaf("ops", set(u16, 8), { kind: "ops" })];
    expect(read(fields, { ops: ["0x0b02", "0x0101", "0x0101"] }).body).toEqual({
      ops: [0x0101, 0x0b02],
    });
  });

  it("lists every required field left empty, and leaves optional ones out", () => {
    const fields = [
      leaf("a", u32, { kind: "number" }),
      leaf("b", u32, { kind: "number" }, true),
    ];
    const reading = read(fields, {});
    expect(reading.empty).toEqual(["a"]);
    expect(reading.body).toEqual({});
  });
});

describe("bodyOf: structs and lists", () => {
  const grantee = struct("Grantee", [
    ["kind", u8],
    ["id", bytes32],
  ]);
  const granteeField: FormField = {
    ...leaf("grantees", list(grantee, 2), {
      kind: "list",
      item: { kind: "struct", fields: {} },
    }),
    maxItems: 2,
    item: {
      ...leaf("grantees", grantee, { kind: "struct", fields: {} }),
      path: "grantees[]",
      fields: [
        {
          ...leaf("kind", u8, {
            kind: "choice",
            choices: [{ value: 1, words: "transactions.doScreen.choose" }],
          }),
          path: "grantees[].kind",
        },
        { ...leaf("id", bytes32, { kind: "wallet" }), path: "grantees[].id" },
      ],
    },
  };

  it("reads each row's fields at its own place", () => {
    const reading = read([granteeField], {
      grantees: [
        { kind: "1", id: WALLET },
        { kind: "2", id: "nope" },
      ],
    });
    expect(reading.problems.get("grantees.1.kind")?.words).toBe(
      "transactions.doScreen.problem.pickOne"
    );
    expect(reading.problems.get("grantees.1.id")?.words).toBe(
      "transactions.doScreen.problem.wallet"
    );
    expect(reading.problems.has("grantees.0.id")).toBe(false);
  });

  it("refuses more rows than the list holds", () => {
    const row = { kind: "1", id: WALLET };
    const reading = read([granteeField], { grantees: [row, row, row] });
    expect(reading.problems.get("grantees")).toEqual({
      words: "transactions.doScreen.problem.tooMany",
      values: { max: 2 },
    });
  });

  /** The reading, or null where reading the body throws. */
  const readOrNull = (
    fields: readonly FormField[],
    typed: Readonly<Record<string, Typed>>
  ) => {
    try {
      return read(fields, typed);
    } catch {
      return null;
    }
  };

  it("lists a set's row just added as empty, and reads the rest", () => {
    const limits: FormField = {
      ...leaf("limits", set(u64, 4), {
        kind: "list",
        item: { kind: "number" },
      }),
      maxItems: 4,
      item: { ...leaf("limits", u64, { kind: "number" }), path: "limits[]" },
    };
    const reading = readOrNull([limits], { limits: ["5", null] });
    expect(reading?.empty).toEqual(["limits.1"]);
    expect(reading?.problems.size).toBe(0);
  });

  const budget = struct("Budget", [
    ["kind", u8],
    ["limit", optional(u64)],
  ]);
  const budgets: FormField = {
    ...leaf("budgets", set(budget, 4), {
      kind: "list",
      item: { kind: "struct", fields: {} },
    }),
    maxItems: 4,
    item: {
      ...leaf("budgets", budget, { kind: "struct", fields: {} }),
      path: "budgets[]",
      fields: [
        { ...leaf("kind", u8, { kind: "number" }), path: "budgets[].kind" },
        {
          ...leaf("limit", u64, { kind: "number" }, true),
          path: "budgets[].limit",
        },
      ],
    },
  };

  it("orders a set's rows when a row leaves its optional wide number empty", () => {
    const reading = readOrNull([budgets], {
      budgets: [
        { kind: "2", limit: null },
        { kind: "1", limit: "7" },
      ],
    });
    expect(reading?.body).toEqual({
      budgets: [{ kind: 1, limit: "7" }, { kind: 2 }],
    });
  });

  it("keeps one of two set rows the codec writes the same way, a number left empty and one of 0", () => {
    const reading = readOrNull([budgets], {
      budgets: [
        { kind: "1", limit: null },
        { kind: "1", limit: "0" },
      ],
    });
    expect(reading?.body).toEqual({ budgets: [{ kind: 1 }] });
  });
});

describe("bodyOf: picks", () => {
  const TOKEN: Hex = `0x${"00".repeat(31)}07`;
  const SAY = { words: "transactions.fields.tokenId" as MessageKey };
  const FIRST: DoPickItem = {
    key: "first",
    value: TOKEN,
    say: SAY,
    sets: { expiry: 100 },
  };
  const items: readonly DoPickItem[] = [
    FIRST,
    { key: "second", value: TOKEN, say: SAY, sets: { expiry: 200 } },
  ];
  const fields = [
    leaf("tokenId", bytes32, {
      kind: "pick",
      items: () => [],
      fills: ["expiry"],
    }),
  ];
  const ctx = ctxWith({ picks: () => items });

  it("tells two items with the same value apart by their keys", () => {
    const second = read(fields, { tokenId: "second" }, ctx);
    expect(second.body).toEqual({ tokenId: TOKEN });
    expect(second.sets).toEqual({ expiry: 200 });
    const first = read(fields, { tokenId: "first" }, ctx);
    expect(first.sets).toEqual({ expiry: 100 });
  });

  it("gives a field the body may hide what the item picked sets", () => {
    const hiding = [
      ...fields,
      leaf("note", u8, {
        kind: "number",
        when: (body) => body["expiry"] === 100,
        otherwise: (body) => (body["expiry"] === 200 ? 2 : 0),
      }),
    ];
    const first = read(hiding, { tokenId: "first", note: "5" }, ctx);
    expect(first.body).toEqual({ tokenId: TOKEN, note: 5 });
    expect(first.hidden).toEqual([]);
    const second = read(hiding, { tokenId: "second", note: "5" }, ctx);
    expect(second.body).toEqual({ tokenId: TOKEN, note: 2 });
    expect(second.hidden).toEqual(["note"]);
  });

  it("refuses a pick whose items share a key", () => {
    const twins: readonly DoPickItem[] = [
      { key: "same", value: TOKEN, say: SAY },
      { key: "same", value: `0x${"00".repeat(31)}08`, say: SAY },
    ];
    const reading = read(
      fields,
      { tokenId: "same" },
      ctxWith({ picks: () => twins })
    );
    expect(reading.problems.get("tokenId")?.words).toBe(
      "transactions.doScreen.cantFill"
    );
    expect(reading.body).toEqual({});
  });

  it("refuses a pick the screen offers nothing for, the entry's items being wrong", () => {
    const reading = read(
      fields,
      { tokenId: "first" },
      ctxWith({ picks: () => null })
    );
    expect(reading.problems.get("tokenId")?.words).toBe(
      "transactions.doScreen.cantFill"
    );
    expect(reading.body).toEqual({});
  });

  it("says why an item that can't be picked now can't", () => {
    const why = { words: "transactions.doScreen.pickNone" as MessageKey };
    const reading = read(
      fields,
      { tokenId: "first" },
      ctxWith({ picks: () => [{ ...FIRST, unavailable: why }] })
    );
    expect(reading.problems.get("tokenId")).toEqual(why);
    expect(reading.body).toEqual({});
  });

  it("lists several picked in the items' order, or in the order picked", () => {
    const plain: readonly DoPickItem[] = [
      { key: "a", value: 1, say: SAY },
      { key: "b", value: 2, say: SAY },
      { key: "c", value: 3, say: SAY },
    ];
    const many = (how: "any" | "ordered") => [
      leaf("ids", list(u32, 3), { kind: "pick", items: () => [], many: how }),
    ];
    const picks = ctxWith({ picks: () => plain });
    expect(read(many("any"), { ids: ["c", "a"] }, picks).body).toEqual({
      ids: [1, 3],
    });
    expect(read(many("ordered"), { ids: ["c", "a"] }, picks).body).toEqual({
      ids: [3, 1],
    });
  });

  it("asks again when the item picked is gone from a refreshed read", () => {
    const reading = read(fields, { tokenId: "third" }, ctx);
    expect(reading.problems.get("tokenId")?.words).toBe(
      "transactions.doScreen.problem.pickOne"
    );
  });

  it("refuses an item that sets a field its pick doesn't fill", () => {
    for (const fills of [undefined, ["endDay"]]) {
      const how: DoField = {
        kind: "pick",
        items: () => [],
        ...(fills === undefined ? {} : { fills }),
      };
      const reading = read(
        [leaf("tokenId", bytes32, how)],
        { tokenId: "second" },
        ctx
      );
      expect(reading.problems.get("tokenId")?.words).toBe(
        "transactions.doScreen.cantFill"
      );
      expect(reading.body).toEqual({});
      expect(reading.sets).toEqual({});
    }
  });

  it("keeps what the item picked carries under its field's name, and refuses it in a row", () => {
    const carrying: readonly DoPickItem[] = [
      { key: "w", value: TOKEN, say: SAY, found: { network: 1 } },
    ];
    const picks = ctxWith({ picks: () => carrying });
    const reading = read(fields, { tokenId: "w" }, picks);
    expect(reading.body).toEqual({ tokenId: TOKEN });
    expect(reading.found).toEqual({ tokenId: { network: 1 } });
    expect(read(fields, {}, picks).found).toEqual({});
    const inRow: DoField = { kind: "pick", items: () => [] };
    const rowPick: FormField = {
      ...leaf("rows", list(bytes32, 4), { kind: "list", item: inRow }),
      item: { ...leaf("rows", bytes32, inRow), path: "rows[]" },
    };
    const rows = read([rowPick], { rows: ["w"] }, picks);
    expect(rows.problems.get("rows.0")?.words).toBe(
      "transactions.doScreen.cantFill"
    );
    expect(rows.found).toEqual({});
  });

  it("refuses an item that carries what it found where its pick has a read of its own", () => {
    const carrying: readonly DoPickItem[] = [
      { key: "w", value: TOKEN, say: SAY, found: { network: 1 } },
    ];
    // The pick's own read finds under the field's name: the item can't.
    const ownRead = [
      leaf("tokenId", bytes32, {
        kind: "pick",
        items: () => [],
        read: () => Promise.resolve({ network: 2 }),
      }),
    ];
    const reading = read(
      ownRead,
      { tokenId: "w" },
      ctxWith({ picks: () => carrying })
    );
    expect(reading.problems.get("tokenId")?.words).toBe(
      "transactions.doScreen.cantFill"
    );
    expect(reading.body).toEqual({});
    expect(reading.found).toEqual({});
  });

  it("refuses what a pick inside a list row sets", () => {
    const inRow: DoField = {
      kind: "pick",
      items: () => [],
      fills: ["expiry"],
    };
    const rowPick: FormField = {
      ...leaf("rows", list(bytes32, 4), { kind: "list", item: inRow }),
      item: { ...leaf("rows", bytes32, inRow), path: "rows[]" },
    };
    const reading = read([rowPick], { rows: ["second"] }, ctx);
    expect(reading.problems.get("rows.0")?.words).toBe(
      "transactions.doScreen.cantFill"
    );
    expect(reading.sets).toEqual({});
  });
});

describe("bodyOf: a field the body may hide", () => {
  it("sees no fixed value, which the change sets only when it is asked for", () => {
    const fields = [
      leaf("kind", u8, { kind: "fixed", value: () => 7 }),
      leaf("shown", u8, {
        kind: "number",
        when: (body) => body["kind"] === undefined,
        otherwise: () => 0,
      }),
      leaf("left", u8, {
        kind: "number",
        when: () => false,
        otherwise: (body) => (body["kind"] === undefined ? 1 : 2),
      }),
    ];
    const reading = read(fields, { shown: "5", left: "5" });
    expect(reading.body).toEqual({ shown: 5, left: 1 });
    expect(reading.hidden).toEqual(["left"]);
  });
});
