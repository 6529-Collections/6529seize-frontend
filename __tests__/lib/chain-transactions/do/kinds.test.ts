/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import {
  bytes,
  bytes32,
  fixedBytes,
  i64,
  string,
  u32,
  u64,
  u8,
  type CeType,
} from "@/lib/chain/codec/schema";
import type { DoField, DoPickItem } from "@/lib/chain-transactions/do/entry";
import {
  bodyOf,
  type Typed,
  type ValueContext,
} from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";
import {
  fileOf,
  flagsOf,
  flagsTyped,
  isFileTyped,
  textBytesOf,
  wordOf,
  type FileHow,
  type FileTyped,
  type FlagsHow,
} from "@/lib/chain-transactions/do/kinds";
import { typedOf } from "@/lib/chain-transactions/do/typedOf";
import { TYPED_WORDS } from "@/tests/support/typedWords";

type TextBytes = Parameters<typeof textBytesOf>[1];

/**
 * The flags, file, word and encoded-text fields of a /transactions/do form
 * (lib/chain-transactions/do/kinds.ts): ticks that write the bitwise OR of
 * their bits; a file's items picked as a pick's are; a 32-byte value
 * typed or pasted; and text its entry encodes to bytes itself. Made-up
 * data: no chain has these flags, files, wallets, values or addresses.
 */

const words = "transactions.groups.assets" as MessageKey;
const say = { words };
const MISTAKE = { problem: { words: "transactions.doScreen.cantFill" } };

const flags = (...values: number[]): FlagsHow => ({
  kind: "flags",
  bits: values.map((value) => ({ value, words })),
});

/** Every subset of `values`, each as ticks, lowest bit first. */
const subsets = (values: readonly number[]): string[][] =>
  values.reduce<string[][]>(
    (all, value) => [...all, ...all.map((s) => [...s, String(value)])],
    [[]]
  );

describe("a flags field's bits", () => {
  it("are fine when each is one power of two, once", () => {
    expect(flagsOf([], flags(1, 2, 2 ** 31, 2 ** 52), u64)).toEqual({
      value: "0",
    });
  });

  it.each([
    ["none", []],
    ["a bit twice", [4, 4]],
    ["a zero", [0, 1]],
    ["a value that isn't one bit", [1, 3]],
    ["a negative bit", [-2, 1]],
    ["a fraction", [0.5, 1]],
    ["a value no number holds exactly", [2 ** 53, 1]],
  ])("are the entry's mistake with %s", (_case, values) => {
    expect(flagsOf(["1"], flags(...values), u64)).toEqual(MISTAKE);
    expect(flagsOf([], flags(...values), u64)).toEqual(MISTAKE);
  });

  it("are the entry's mistake when one is too big for its field", () => {
    expect(flagsOf([], flags(1, 128), u8)).toEqual({ value: 0 });
    expect(flagsOf([], flags(1, 256), u8)).toEqual(MISTAKE);
    expect(flagsOf([], flags(2 ** 31), u32)).toEqual({ value: 0 });
    expect(flagsOf([], flags(2 ** 32), u32)).toEqual(MISTAKE);
    // Bits are never a signed integer's.
    expect(flagsOf([], flags(1, 2), i64)).toEqual(MISTAKE);
  });
});

describe("a flags field's value", () => {
  it("is the bitwise OR of the bits ticked", () => {
    const how = flags(1, 2, 8);
    expect(flagsOf(["2", "8"], how, u8)).toEqual({ value: 10 });
    expect(flagsOf(["8", "1"], how, u8)).toEqual({ value: 9 });
    // A bit ticked twice is in the value once: an OR, never a sum.
    expect(flagsOf(["8", "8"], how, u8)).toEqual({ value: 8 });
  });

  it("is 0 with nothing ticked", () => {
    expect(flagsOf([], flags(1, 2), u8)).toEqual({ value: 0 });
    expect(flagsOf(null, flags(1, 2), u8)).toEqual({ value: 0 });
  });

  it("keeps a high bit whole, as the field's type takes it", () => {
    expect(flagsOf(["2147483648", "1"], flags(1, 2 ** 31), u32)).toEqual({
      value: 2_147_483_649,
    });
    expect(flagsOf(["1099511627776", "1"], flags(1, 2 ** 40), u64)).toEqual({
      value: "1099511627777",
    });
  });

  it("refuses a tick that isn't one of the bits, never dropping it", () => {
    const how = flags(1, 2, 4);
    expect(flagsOf(["1", "16"], how, u8)).toEqual(MISTAKE);
    expect(flagsOf(["1.0"], how, u8)).toEqual(MISTAKE);
    expect(flagsOf([true], how, u8)).toEqual(MISTAKE);
  });
});

describe("a flags value as ticked", () => {
  it.each([
    ["u8", u8, [1, 2, 128]],
    ["u32", u32, [1, 4, 2 ** 31]],
    ["u64", u64, [1, 2 ** 40, 2 ** 52]],
  ] as const)(
    "round-trips the value of every set of ticks (%s)",
    (_name, type: CeType, values) => {
      const how = flags(...values);
      for (const ticks of subsets(values)) {
        const read = flagsOf(ticks, how, type);
        if (!("value" in read)) {
          throw new Error(`no value for ${ticks.join(",")}`);
        }
        expect(flagsTyped(read.value, how)).toEqual(ticks);
        expect(flagsOf(flagsTyped(read.value, how), how, type)).toEqual(read);
      }
    }
  );

  it("reads a value given as a number, a bigint or its digits", () => {
    const how = flags(1, 4);
    expect(flagsTyped(5, how)).toEqual(["1", "4"]);
    expect(flagsTyped(5n, how)).toEqual(["1", "4"]);
    expect(flagsTyped("5", how)).toEqual(["1", "4"]);
    expect(flagsTyped(0, how)).toEqual([]);
  });

  it("refuses a value with a bit the field doesn't have, never dropping it", () => {
    const how = flags(1, 2, 4);
    expect(flagsOf(flagsTyped(17, how), how, u8)).toEqual(MISTAKE);
    expect(flagsOf(flagsTyped("17", how), how, u8)).toEqual(MISTAKE);
    expect(flagsOf(flagsTyped(5, how), how, u8)).toEqual({ value: 5 });
  });

  it.each([[-1], [-1n], [1.5], ["0x5"], ["five"], [null], [undefined]])(
    "refuses %p, which isn't a whole number of zero or more",
    (value) => {
      const how = flags(1, 2, 4);
      expect(flagsOf(flagsTyped(value, how), how, u8)).toEqual(MISTAKE);
    }
  );
});

describe("a file field", () => {
  const wallet = (n: string) => `0x${n.repeat(20)}`;
  const item = (key: string, extra: Partial<DoPickItem> = {}): DoPickItem => ({
    key,
    value: wallet(key),
    say,
    ...extra,
  });
  const ITEMS = [item("01"), item("02"), item("03")];
  const file = (picked: readonly string[], items = ITEMS): FileTyped => ({
    name: "wallets.txt",
    picked,
    items,
  });
  const one: FileHow = { kind: "file", read: () => ITEMS };
  const inFileOrder: FileHow = { ...one, many: "any" };
  const inPickOrder: FileHow = { ...one, many: "ordered" };

  it("tells a file field's own value from any other", () => {
    expect(isFileTyped(file([]))).toBe(true);
    const refused: Typed = { name: "a.txt", picked: [], problem: say };
    expect(isFileTyped(refused)).toBe(true);
    expect(isFileTyped(null)).toBe(false);
    expect(isFileTyped(["01"])).toBe(false);
    expect(isFileTyped({ picked: [] })).toBe(false);
    expect(isFileTyped({ name: "a.txt", items: [] })).toBe(false);
  });

  it("is empty until a file is chosen, and until one of its items is picked", () => {
    expect(fileOf(null, one, true)).toEqual({ empty: true });
    expect(fileOf(file([]), one, true)).toEqual({ empty: true });
  });

  it("gives a refused file's words, so nothing from it can be signed", () => {
    const unread = { words: "transactions.doFile.unread" as MessageKey };
    const refused: Typed = { name: "a.bin", picked: [], problem: unread };
    expect(fileOf(refused, one, true)).toEqual({ problem: unread });
  });

  it("gives the one item picked, and what it sets", () => {
    const sets = { classIndex: 1 };
    const items = [item("01"), item("02", { sets })];
    const fills: FileHow = { ...one, fills: ["classIndex"] };
    expect(fileOf(file(["01"], items), fills, true)).toEqual({
      value: wallet("01"),
    });
    expect(fileOf(file(["02"], items), fills, true)).toEqual({
      value: wallet("02"),
      sets,
    });
    expect(fileOf(file(["01", "02"], items), fills, true)).toEqual({
      problem: { words: "transactions.doScreen.problem.pickOne" },
    });
  });

  it("refuses an item that sets a field its file field doesn't fill, as the entry's mistake", () => {
    const items = [item("01"), item("02", { sets: { classIndex: 1 } })];
    expect(fileOf(file(["01"], items), one, true)).toEqual(MISTAKE);
    const other: FileHow = { ...one, fills: ["day"] };
    expect(fileOf(file(["01"], items), other, true)).toEqual(MISTAKE);
  });

  it("lists several in the file's order for any, in the order picked for ordered", () => {
    expect(fileOf(file(["03", "01"]), inFileOrder, true)).toEqual({
      value: [wallet("01"), wallet("03")],
    });
    expect(fileOf(file(["03", "01"]), inPickOrder, true)).toEqual({
      value: [wallet("03"), wallet("01")],
    });
  });

  it("refuses items sharing a key as the entry's mistake", () => {
    const twice = [item("01"), item("01")];
    expect(fileOf(file(["01"], twice), one, true)).toEqual(MISTAKE);
  });

  it("gives what an item found only at the body's top, and refuses it in a row", () => {
    const found = { line: 2 };
    const items = [item("01", { found }), item("02")];
    expect(fileOf(file(["01"], items), one, true)).toEqual({
      value: wallet("01"),
      found,
    });
    expect(fileOf(file(["02"], items), one, false)).toEqual(MISTAKE);
  });
});

const NOT_WORD = { problem: { words: "transactions.doScreen.problem.word" } };
const NOT_TEXT = { problem: { words: "transactions.doScreen.problem.text" } };

describe("a word field", () => {
  it.each(TYPED_WORDS)("reads %j as every rule does: %j", (text, word) => {
    expect(wordOf(text)).toEqual(word === null ? NOT_WORD : { value: word });
  });
});

describe("a text field its entry encodes to bytes", () => {
  // A documentation address, encoded by a made-up table.
  const ADDRESS = "/ip4/192.0.2.1/tcp/4001";
  const ENCODED: Hex = "0x04c000020106000fa1";
  const encode: TextBytes = (text) => (text === ADDRESS ? ENCODED : null);
  const giving =
    (hex: string): TextBytes =>
    () =>
      hex as Hex;

  it("gives the bytes the entry encodes the text to", () => {
    const seen: string[] = [];
    const told: TextBytes = (text) => {
      seen.push(text);
      return encode(text);
    };
    expect(textBytesOf(ADDRESS, told, bytes(64))).toEqual({ value: ENCODED });
    expect(seen).toEqual([ADDRESS]);
  });

  it("refuses text the entry can't encode, or throws on", () => {
    expect(textBytesOf("/ip4/192.0.2.1", encode, bytes(64))).toEqual(NOT_TEXT);
    const throws: TextBytes = () => {
      throw new Error("not an address");
    };
    expect(textBytesOf(ADDRESS, throws, bytes(64))).toEqual(NOT_TEXT);
  });

  it.each([
    ["as many bytes as the field holds", bytes(9), true],
    ["fewer bytes than the field holds", bytes(10), true],
    ["more bytes than the field holds", bytes(8), false],
    ["exactly the field's size", fixedBytes(9), true],
    ["fewer bytes than the field's size", fixedBytes(10), false],
    ["bytes into a text field", string(64), false],
  ] as const)("takes %s: %p", (_case, type: CeType, taken) => {
    expect(textBytesOf(ADDRESS, encode, type)).toEqual(
      taken ? { value: ENCODED } : NOT_TEXT
    );
  });

  it.each([["0x123"], ["0xzz"], ["1234"], [""]])(
    "refuses %p, which isn't whole bytes",
    (hex) => {
      expect(textBytesOf(ADDRESS, giving(hex), bytes(64))).toEqual(NOT_TEXT);
    }
  );

  it("takes no bytes at all where the field holds none", () => {
    expect(textBytesOf(ADDRESS, giving("0x"), bytes(64))).toEqual({
      value: "0x",
    });
  });

  it("gives an encoder's upper-case bytes in lower case", () => {
    expect(
      textBytesOf(ADDRESS, giving("0x04C000020106000FA1"), bytes(64))
    ).toEqual({ value: ENCODED });
  });
});

describe("word and encoded text fields in a body", () => {
  const LOWER = `0x${"0a1b2c3d".repeat(8)}`;
  const UPPER = `0x${"0A1B2C3D".repeat(8)}`;
  const ADDRESS = "/ip4/192.0.2.1/tcp/4001";
  const ENCODED: Hex = "0x04c000020106000fa1";
  const encode: TextBytes = (text) => (text === ADDRESS ? ENCODED : null);
  const leaf = (name: string, type: CeType, how: DoField): FormField => ({
    name,
    path: name,
    type,
    how,
    label: `transactions.fields.${name}` as MessageKey,
    optional: false,
  });
  const ctx: ValueContext = {
    currency: null,
    lookup: () => undefined,
    picks: () => [],
  };
  const fields = [
    leaf("model", bytes32, { kind: "word" }),
    leaf("address", bytes(64), { kind: "text", bytes: encode }),
    leaf("note", string(64), { kind: "text" }),
  ];

  it("writes a pasted word in lower case, and the bytes of encoded text", () => {
    const reading = bodyOf(
      fields,
      { model: ` ${UPPER}\n`, address: ADDRESS, note: ADDRESS },
      ctx
    );
    expect(reading.problems.size).toBe(0);
    expect(reading.body).toEqual({
      model: LOWER,
      address: ENCODED,
      note: ADDRESS,
    });
  });

  it("says what is wrong with a word that isn't one and text the entry can't encode", () => {
    const reading = bodyOf(
      fields,
      { model: LOWER.slice(0, -1), address: "/ip4/192.0.2.1", note: "" },
      ctx
    );
    expect(Object.fromEntries(reading.problems)).toEqual({
      model: NOT_WORD.problem,
      address: NOT_TEXT.problem,
    });
    expect(reading.empty).toEqual(["note"]);
  });

  it("starts a word field from a value as it is, so one that isn't a word is refused", () => {
    const start = { currency: null, picks: () => [] };
    const model = fields[0] as FormField;
    expect(typedOf(model, LOWER, {}, start)).toBe(LOWER);
    const short = typedOf(model, LOWER.slice(0, -1), {}, start);
    expect(short).toBe(LOWER.slice(0, -1));
    expect(
      bodyOf([model], { model: short }, ctx).problems.get("model")
    ).toEqual(NOT_WORD.problem);
  });

  it("starts an encoded text field from nothing, and a plain one as given", () => {
    const start = { currency: null, picks: () => [] };
    expect(typedOf(fields[1] as FormField, ENCODED, {}, start)).toBeNull();
    expect(typedOf(fields[2] as FormField, ADDRESS, {}, start)).toBe(ADDRESS);
  });
});
