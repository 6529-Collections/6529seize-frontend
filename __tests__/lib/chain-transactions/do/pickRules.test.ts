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
  flagsValue,
  pickedItems,
  pickItemsProblems,
  signerWallets,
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
  it("stay apart by key when they share a value, and picking the second gives the second", () => {
    expect(pickItemsProblems(CLASSES)).toEqual([]);
    const picked = pickedItems(CLASSES, ["class-1"]);
    expect(picked).toEqual({ items: [CLASSES[1]] });
    // A read that refreshes the list in another order keeps the same pick.
    expect(pickedItems([...CLASSES].reverse(), ["class-1"])).toEqual(picked);
  });

  it("are refused as the entry's mistake when a key is missing or shared, or an item of several sets fields", () => {
    expect(
      pickItemsProblems([
        { key: "", value: 1, say },
        { key: "a", value: 1, say },
        { key: "a", value: 2, say },
      ])
    ).toEqual(["an item with no key", "key a twice"]);
    expect(pickItemsProblems(CLASSES, "any")).toEqual([
      "class-0: sets other fields in a pick of several",
      "class-1: sets other fields in a pick of several",
    ]);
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

  it("writes the bitwise OR of the bits ticked", () => {
    const flags = bits(1, 2, 8);
    expect(flagsProblems(flags)).toEqual([]);
    expect(flagsValue(flags, [2, 8])).toBe(10n);
    expect(flagsValue(flags, [])).toBe(0n);
    expect(flagsValue(bits(2 ** 40, 1), [2 ** 40, 1])).toBe(2n ** 40n + 1n);
  });

  it("refuses a bit given twice, a value that isn't one bit, and no bits", () => {
    expect(flagsProblems(bits(4, 4))).toEqual(["bit 4 twice"]);
    expect(flagsProblems(bits(0, 3, -2, 0.5, 2 ** 53))).toEqual([
      "0 isn't one bit",
      "3 isn't one bit",
      "-2 isn't one bit",
      "0.5 isn't one bit",
      `${2 ** 53} isn't one bit`,
    ]);
    expect(flagsProblems([])).toEqual(["no flags"]);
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
