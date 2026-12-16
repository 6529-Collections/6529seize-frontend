/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import type {
  DoChoice,
  DoPickItem,
  DoSigner,
} from "@/lib/chain-transactions/do/entry";
import {
  flagsProblems,
  flagsTicked,
  flagsValue,
  pickedItems,
  pickItemsProblems,
  signerWallets,
  takesFound,
} from "@/lib/chain-transactions/do/pickRules";

/**
 * The rules a /transactions/do screen holds an entry's picks to while it
 * runs (lib/chain-transactions/do/pickRules.ts). Made-up data: no chain
 * has these works, classes or wallets.
 */

const say = { words: "transactions.groups.assets" } as const;
const WORK = `0x${"ab".repeat(32)}`;

/** Two editions of one work, apart only in the class each sets. */
const CLASSES: readonly DoPickItem[] = [
  { key: "class-0", value: WORK, say, sets: { classIndex: 0 } },
  { key: "class-1", value: WORK, say, sets: { classIndex: 1 } },
];

describe("a pick's items", () => {
  it.each([" first", "last ", " "])("refuses a padded key %p", (key) => {
    expect(
      pickItemsProblems([{ key, value: WORK, say }], undefined, [], true)
    ).toEqual(["an item key starts or ends with whitespace"]);
  });

  it("stay apart by key when they share a value, and picking the second gives the second", () => {
    expect(pickItemsProblems(CLASSES, undefined, undefined, true)).toEqual([]);
    const picked = pickedItems(CLASSES, ["class-1"]);
    expect(picked).toEqual({ items: [CLASSES[1]] });
    // A read that refreshes the list in another order keeps the same pick.
    expect(pickedItems([...CLASSES].reverse(), ["class-1"])).toEqual(picked);
  });

  it("are refused as the entry's mistake when a key is missing or shared, or an item of several sets fields", () => {
    expect(
      pickItemsProblems(
        [
          { key: "", value: 1, say },
          { key: "a", value: 1, say },
          { key: "a", value: 2, say },
        ],
        undefined,
        undefined,
        true
      )
    ).toEqual(["an item with no key", "key a twice"]);
    expect(pickItemsProblems(CLASSES, "any", undefined, false)).toEqual([
      "class-0: sets other fields in a pick of several",
      "class-1: sets other fields in a pick of several",
    ]);
    expect(pickItemsProblems(CLASSES, "any", [], false)).toEqual([
      "class-0: sets other fields in a pick of several",
      "class-1: sets other fields in a pick of several",
    ]);
  });

  it("set only the fields their field fills, which the form never shows", () => {
    expect(pickItemsProblems(CLASSES, undefined, ["classIndex"], true)).toEqual(
      []
    );
    expect(pickItemsProblems(CLASSES, undefined, ["serial"], true)).toEqual([
      "class-0: sets classIndex, which its field doesn't fill",
      "class-1: sets classIndex, which its field doesn't fill",
    ]);
    // A field with no fills is given [], and then no item may set anything.
    expect(pickItemsProblems(CLASSES, undefined, [], true)).toEqual([
      "class-0: sets classIndex, which its field doesn't fill",
      "class-1: sets classIndex, which its field doesn't fill",
    ]);
    const both: DoPickItem = {
      key: "both",
      value: WORK,
      say,
      sets: { classIndex: 0, serial: 7 },
    };
    expect(pickItemsProblems([both], undefined, ["classIndex"], true)).toEqual([
      "both: sets serial, which its field doesn't fill",
    ]);
    expect(
      pickItemsProblems(
        [{ key: "none", value: WORK, say }],
        undefined,
        [],
        true
      )
    ).toEqual([]);
  });

  it("carry what they found only in a pick of one, where it goes to found under the field's name", () => {
    const network = { networkId: `0x${"cd".repeat(32)}`, signer: "wallet" };
    const items: readonly DoPickItem[] = [
      { key: "with", value: WORK, say, found: network },
      { key: "without", value: WORK, say },
    ];
    expect(pickItemsProblems(items, undefined, undefined, true)).toEqual([]);
    expect(pickItemsProblems(items, undefined, [], true)).toEqual([]);
    // Picked, the item comes back whole, what it found with it.
    expect(pickedItems(items, ["with"])).toEqual({ items: [items[0]] });
    for (const many of ["any", "ordered"] as const) {
      expect(pickItemsProblems(items, many, undefined, false)).toEqual([
        "with: carries found in a pick of several",
      ]);
    }
  });

  it("carry what they found only where their field can take it", () => {
    const network = { networkId: `0x${"cd".repeat(32)}`, signer: "wallet" };
    const items: readonly DoPickItem[] = [
      { key: "with", value: WORK, say, found: network },
      { key: "without", value: WORK, say },
    ];
    const read = async (): Promise<unknown> => null;
    // A pick or a file of one at the body's top takes it; a file's own
    // read, which turns its text into items, is no read of the item.
    expect(takesFound({ kind: "pick" }, true)).toBe(true);
    expect(takesFound({ kind: "file", read }, true)).toBe(true);
    // Nested in a struct or a list, found under the field's name could
    // put one row's wallet under another's; a pick with its own read has
    // that read's result under its name; a pick of several takes none.
    const cannot = [
      takesFound({ kind: "pick" }, false),
      takesFound({ kind: "file", read }, false),
      takesFound({ kind: "pick", read }, true),
      takesFound({ kind: "pick", many: "any" }, true),
      takesFound({ kind: "file", many: "ordered", read }, true),
    ];
    expect(cannot).toEqual([false, false, false, false, false]);
    expect(pickItemsProblems(items, undefined, [], false)).toEqual([
      "with: carries found where its field can't take it",
    ]);
    expect(
      pickItemsProblems([items[1] as DoPickItem], undefined, [], false)
    ).toEqual([]);
  });

  it("are picked in their own order for any, in the order picked for ordered", () => {
    const items: readonly DoPickItem[] = ["a", "b", "c"].map((key) => ({
      key,
      value: key,
      say,
    }));
    const keys = (picked: ReturnType<typeof pickedItems>) =>
      "items" in picked ? picked.items.map((item) => item.key) : picked;
    expect(keys(pickedItems(items, ["c", "a"], "any"))).toEqual(["a", "c"]);
    expect(keys(pickedItems(items, ["c", "a"], "ordered"))).toEqual(["c", "a"]);
  });

  it("don't stand when one went, can't be picked, is picked twice, or one pick holds two", () => {
    const items: readonly DoPickItem[] = [
      { key: "a", value: 1, say },
      { key: "b", value: 2, say, unavailable: say },
    ];
    expect(pickedItems(items, ["z"])).toEqual({ problem: "gone" });
    expect(pickedItems(items, ["b"])).toEqual({ problem: "unavailable" });
    expect(pickedItems(items, ["a", "a"], "any")).toEqual({ problem: "twice" });
    expect(pickedItems(items, ["a", "b"])).toEqual({ problem: "one" });
    expect(pickedItems(items, [])).toEqual({ items: [] });
  });
});

describe("a flags field", () => {
  const bits = (...values: number[]): DoChoice[] =>
    values.map((value) => ({ value, words: "transactions.groups.assets" }));

  it("writes the bitwise OR of the bits ticked, in bigint", () => {
    const flags = bits(1, 2, 8);
    expect(flagsProblems(flags)).toEqual([]);
    expect(flagsValue(flags, [2, 8])).toBe(10n);
    expect(flagsValue(flags, [])).toBe(0n);
    // A bit ticked twice is still one bit: OR, never a sum (8n) or XOR (0n).
    expect(flagsValue(flags, [8, 8])).toBe(8n);
    expect(flagsValue(bits(2 ** 40, 1), [2 ** 40, 1])).toBe(2n ** 40n + 1n);
  });

  it("refuses a ticked value that isn't one of its bits, never dropping it", () => {
    expect(flagsValue(bits(1, 2), [4])).toBeNull();
    expect(flagsValue(bits(1, 2), [1, 3])).toBeNull();
    expect(flagsValue(bits(1, 2), [2, 1])).toBe(3n);
  });

  it("reads back from a body's value the bits it ticks, or refuses it", () => {
    const flags = bits(1, 2, 8);
    for (const value of [10n, 10, "10"]) {
      expect(flagsTicked(flags, value)).toEqual([2, 8]);
    }
    expect(flagsTicked(flags, 0)).toEqual([]);
    for (const value of [16, 4n, 11 + 4, -1, -1n, 1.5, "0x0a", "", "1e1"]) {
      expect(flagsTicked(flags, value)).toBeNull();
    }
    for (const value of [undefined, null, [2, 8], { flags: 10 }, true]) {
      expect(flagsTicked(flags, value)).toBeNull();
    }
  });

  it("refuses a bit given twice, a value that isn't one bit, no bits, and a bit its field can't hold", () => {
    expect(flagsProblems(bits(4, 4))).toEqual(["bit 4 twice"]);
    expect(flagsProblems(bits(0, 3, -2, 0.5, 2 ** 53))).toEqual([
      "0 isn't one bit",
      "3 isn't one bit",
      "-2 isn't one bit",
      "0.5 isn't one bit",
      `${2 ** 53} isn't one bit`,
    ]);
    expect(flagsProblems([])).toEqual(["no flags"]);
    // A u8 holds bits 1 to 128.
    expect(flagsProblems(bits(1, 128, 256), 8)).toEqual([
      "bit 256 doesn't fit 8 bits",
    ]);
    expect(flagsProblems(bits(1, 128, 256))).toEqual([]);
  });
});

describe("the wallets that co-sign", () => {
  const wallet = (n: string): Hex => `0x${n.repeat(20)}`;
  const A = wallet("0a");
  const B = wallet("0b");
  const C = wallet("0c");
  const D = wallet("0d");
  const offered: readonly Hex[] = [D, C, B];

  it("are every wallet offered but entry 0's, ascending, where the role picks none", () => {
    const signer: DoSigner = {
      role: 2,
      words: "transactions.groups.assets",
      wallets: () => [...offered, A],
    };
    expect(signerWallets(signer, [], A, {}, null)).toEqual({
      wallets: [B, C, D],
    });
  });

  it("list a wallet offered twice, in either case, once, so it signs once", () => {
    const upper = `0x${"0B".repeat(20)}` as Hex;
    const signer: DoSigner = {
      role: 2,
      words: "transactions.groups.assets",
      wallets: () => [C, B, upper, C, A, A],
    };
    expect(signerWallets(signer, [], A, {}, null)).toEqual({
      wallets: [B, C],
    });
  });

  it("are those picked, ascending, once the pick is complete", () => {
    // "Any 2 of B and C, or D alone": a bigger pick than a smallest set is
    // refused, as the chain refuses it.
    const complete = (picked: readonly Hex[]) =>
      (picked.length === 1 && picked[0] === D) ||
      (picked.length === 2 && !picked.includes(D));
    const signer: DoSigner = {
      role: 2,
      words: "transactions.groups.assets",
      wallets: () => offered,
      pick: { complete, helps: () => true },
    };
    const upper = C.toUpperCase().replace("0X", "0x") as Hex;
    expect(signerWallets(signer, [upper, B], A, {}, null)).toEqual({
      wallets: [B, C],
    });
    expect(signerWallets(signer, [D], A, {}, null)).toEqual({ wallets: [D] });
    expect(signerWallets(signer, [B], A, {}, null)).toEqual({
      problem: "incomplete",
    });
    expect(signerWallets(signer, [B, C, D], A, {}, null)).toEqual({
      problem: "incomplete",
    });
    expect(signerWallets(signer, [A], A, {}, null)).toEqual({
      problem: "entryZero",
    });
    expect(
      signerWallets(signer, [B, `0x${"0e".repeat(20)}`], A, {}, null)
    ).toEqual({
      problem: "notOffered",
    });
    expect(signerWallets(signer, [B, B], A, {}, null)).toEqual({
      problem: "twice",
    });
  });
});
