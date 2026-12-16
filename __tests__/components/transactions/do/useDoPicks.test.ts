/**
 * @jest-environment node
 */
import type { MessageKey } from "@/i18n/messages";
import { i64, list, u32, u8, type CeType } from "@/lib/chain/codec/schema";
import type {
  DoContext,
  DoMany,
  DoPickItem,
} from "@/lib/chain-transactions/do/entry";
import { bodyOf } from "@/lib/chain-transactions/do/fieldValues";
import type { Form, FormField } from "@/lib/chain-transactions/do/form";

import {
  devFileProblems,
  devStartFlags,
  pickOffers,
  startFlagsProblems,
} from "@/components/transactions/do/useDoPicks";

/**
 * The items an entry's read gives a pick are held to the pick rules as
 * soon as they are known (useDoPicks.ts pickOffers): items with no key, a
 * key two items share, an item of a pick of several that sets other
 * fields, or an item that sets a field its field doesn't fill are the
 * entry's mistake. The console names the entry, the field and the
 * mistake, the pick offers nothing, and its field refuses.
 */

const SAY = { words: "transactions.fields.ids" as MessageKey };
const CTX: DoContext = {
  wallet: null,
  identity: null,
  params: {},
  signal: new AbortController().signal,
};

const item = (key: string, value: number, more = {}): DoPickItem => ({
  key,
  value,
  say: SAY,
  ...more,
});

const pickField = (
  name: string,
  items: readonly DoPickItem[],
  many?: DoMany,
  fills?: readonly string[]
): FormField => {
  const type: CeType = many === undefined ? u32 : list(u32, 4);
  return {
    name,
    path: name,
    type,
    how: {
      kind: "pick",
      items: () => items,
      ...(many === undefined ? {} : { many }),
      ...(fills === undefined ? {} : { fills }),
    },
    label: `transactions.fields.${name}` as MessageKey,
    optional: false,
  };
};

const formOf = (...fields: FormField[]): Form => ({
  fields,
  left: [],
  fromPick: [],
  unfilled: [],
});

describe("pickOffers", () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    logged = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    logged.mockRestore();
  });

  it("offers an entry's items as its read gives them, and logs nothing", () => {
    const items = [item("a", 1), item("b", 1, { sets: { other: 2 } })];
    const offers = pickOffers(
      "test-entry",
      [formOf(pickField("id", items, undefined, ["other"]))],
      null,
      CTX
    );
    expect(offers.items.get("id")).toBe(items);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a key two items share",
      [item("a", 1), item("a", 2)],
      undefined,
      "key a twice",
    ],
    [
      "an item with no key",
      [item("", 1), item("b", 2)],
      undefined,
      "an item with no key",
    ],
    [
      "an item of a pick of several that sets other fields",
      [item("a", 1), item("b", 2, { sets: { other: 3 } })],
      "any" as const,
      "b: sets other fields in a pick of several",
    ],
    [
      "an item that sets a field its field doesn't fill",
      [item("a", 1), item("b", 2, { sets: { other: 3 } })],
      undefined,
      "b: sets other, which its field doesn't fill",
    ],
  ])(
    "offers nothing for %s, names it in the console, and the field refuses",
    (_case, items, many, mistake) => {
      const field = pickField("ids", items, many);
      const offers = pickOffers("test-entry", [formOf(field)], null, CTX);
      expect(offers.items.get("ids")).toBeNull();
      expect(logged).toHaveBeenCalledTimes(1);
      const [text] = logged.mock.calls[0] as [string];
      expect(text).toContain("/transactions/do/test-entry");
      expect(text).toContain('"ids"');
      expect(text).toContain(mistake);
      const first = items[0]?.key ?? "";
      const reading = bodyOf(
        [field],
        { ids: many === undefined ? first : [first] },
        {
          currency: null,
          lookup: () => undefined,
          // As the form reads them: a pick with no entry here offers
          // nothing; a pick the entry got wrong, null.
          picks: (at) => {
            const offered = offers.items.get(at);
            return offered === undefined ? [] : offered;
          },
        }
      );
      expect(reading.problems.get("ids")?.words).toBe(
        "transactions.doScreen.cantFill"
      );
      expect(reading.body).toEqual({});
    }
  );

  it("takes what an item found only at the body's top, where its pick has no read of its own", () => {
    const carrying = [item("a", 1, { found: { line: 1 } })];
    const top = pickField("id", carrying);
    const withRead: FormField = {
      ...pickField("own", carrying),
      how: {
        kind: "pick",
        items: () => carrying,
        read: () => Promise.resolve(null),
      },
    };
    const inRow = pickField("row", carrying);
    const rows: FormField = {
      ...pickField("rows", []),
      type: list(u32, 4),
      how: { kind: "list", item: inRow.how },
      item: { ...inRow, path: "rows[]" },
    };
    const offers = pickOffers(
      "test-entry",
      [formOf(top, withRead, rows)],
      null,
      CTX
    );
    expect(offers.items.get("id")).toBe(carrying);
    expect(offers.items.get("own")).toBeNull();
    expect(offers.items.get("rows[]")).toBeNull();
    expect(logged.mock.calls.map(([text]) => text as string)).toEqual([
      `/transactions/do/test-entry: the items of the pick "own" can't be offered: a: carries found where its field can't take it`,
      `/transactions/do/test-entry: the items of the pick "rows[]" can't be offered: a: carries found where its field can't take it`,
    ]);
  });

  it("holds each pick to the rules on its own", () => {
    const good = pickField("id", [item("a", 1)]);
    const bad = pickField("ids", [item("x", 1), item("x", 2)], "any");
    const offers = pickOffers("test-entry", [formOf(good, bad)], null, CTX);
    expect(offers.items.get("id")).toHaveLength(1);
    expect(offers.items.get("ids")).toBeNull();
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("names a flag the field's width can't hold, and nothing for one it can", () => {
    const fits = pickOffers(
      "test-entry",
      [formOf(flagsField("perms", u8, [1, 2, 128]))],
      null,
      CTX
    );
    expect(fits.items.size).toBe(0);
    expect(logged).not.toHaveBeenCalled();
    pickOffers(
      "test-entry",
      [formOf(flagsField("perms", u8, [1, 256]))],
      null,
      CTX
    );
    expect(logged).toHaveBeenCalledTimes(1);
    const [text] = logged.mock.calls[0] as [string];
    expect(text).toContain("/transactions/do/test-entry");
    expect(text).toContain('"perms"');
    expect(text).toContain("bit 256 doesn't fit 8 bits");
  });

  it("names every flag of a field that isn't a uint, as the field refuses it", () => {
    pickOffers(
      "test-entry",
      [formOf(flagsField("perms", i64, [1]))],
      null,
      CTX
    );
    expect(logged).toHaveBeenCalledTimes(1);
    const [text] = logged.mock.calls[0] as [string];
    expect(text).toContain('"perms"');
    expect(text).toContain("bit 1 doesn't fit 0 bits");
  });
});

describe("devFileProblems", () => {
  it("names the entry, the file field and each mistake, as a pick's are named", () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    devFileProblems("test-entry", "grants", [
      "key a twice",
      "an item with no key",
    ]);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]?.[0]).toBe(
      '/transactions/do/test-entry: the items of the file field "grants" can\'t be offered: key a twice; an item with no key'
    );
    logged.mockRestore();
  });

  it("logs nothing where the file's items have no mistakes", () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    devFileProblems("test-entry", "grants", []);
    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});

const BIT_WORDS = "transactions.fields.perms" as MessageKey;

function flagsField(
  name: string,
  type: CeType,
  bits: readonly number[]
): FormField {
  return {
    name,
    path: name,
    type,
    how: {
      kind: "flags",
      bits: bits.map((value) => ({ value, words: BIT_WORDS })),
    },
    label: `transactions.fields.${name}` as MessageKey,
    optional: false,
  };
}

describe("startFlagsProblems", () => {
  const perms = flagsField("perms", u8, [1, 2]);

  it("names a flags field whose starting value ticks a flag it doesn't offer", () => {
    expect(startFlagsProblems([perms], { perms: 5 })).toEqual(["perms"]);
    expect(startFlagsProblems([perms], { perms: "x" })).toEqual(["perms"]);
  });

  it("names none where each value ticks only flags the field offers", () => {
    expect(startFlagsProblems([perms], { perms: 3 })).toEqual([]);
    expect(startFlagsProblems([perms], { perms: "0" })).toEqual([]);
    expect(startFlagsProblems([perms], {})).toEqual([]);
  });

  it("looks inside a struct and each row of a list", () => {
    const row: FormField = {
      ...flagsField("rows", list(u8, 4), []),
      how: { kind: "list", item: { kind: "flags", bits: [] } },
      item: { ...perms, path: "rows[]" },
    };
    const group: FormField = {
      ...flagsField("group", u8, []),
      how: { kind: "struct", fields: {} },
      fields: [{ ...perms, path: "group.perms" }],
    };
    expect(
      startFlagsProblems([row, group], {
        rows: [1, 4, 2],
        group: { perms: 8 },
      })
    ).toEqual(["rows[]", "group.perms"]);
  });

  it("logs each one in development, naming the entry", () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    devStartFlags("test-entry", [perms], { perms: 4 });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]?.[0]).toContain(
      '/transactions/do/test-entry: the prefill of "perms"'
    );
    logged.mockRestore();
  });
});
