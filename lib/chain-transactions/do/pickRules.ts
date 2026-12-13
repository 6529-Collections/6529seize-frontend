import type { Hex } from "viem";

import type { DoBody, DoChoice, DoMany, DoPickItem, DoSigner } from "./entry";

/**
 * The rules a /transactions/do screen holds an entry's picks to while it
 * runs, where what the entry gives comes from its reads or the person and
 * can't be checked before (entries.test.ts checks the rest): a pick's
 * items, a flags field's bits, and the wallets picked to co-sign.
 */

/**
 * The entry's own mistakes in the items a pick or a file field offers:
 * an item with no key, a key two items share, or an item of a pick of
 * several that sets other fields. The screen refuses such a field as a
 * mistake in the entry, never as the person's.
 */
export function pickItemsProblems(
  items: readonly DoPickItem[],
  many?: DoMany
): string[] {
  const problems: string[] = [];
  const keys = new Set<string>();
  for (const item of items) {
    if (item.key === "") {
      problems.push("an item with no key");
    } else if (keys.has(item.key)) {
      problems.push(`key ${item.key} twice`);
    }
    keys.add(item.key);
    if (many !== undefined && item.sets !== undefined) {
      problems.push(`${item.key}: sets other fields in a pick of several`);
    }
  }
  return problems;
}

/** The items picked, or why the pick doesn't stand as it is. */
type Picked =
  | { readonly items: readonly DoPickItem[] }
  | { readonly problem: "gone" | "unavailable" | "twice" | "one" };

/**
 * The items the keys in `picked` name, as the body takes them: the one,
 * for a pick of one; for "any", in the items' own order; for "ordered", in
 * the order they were picked. The screen keeps keys, never places, so a
 * read that refreshes the list keeps the same items picked. A key no item
 * has any more ("gone"), an item that can't be picked now, a key picked
 * twice, or more than one key in a pick of one, and the pick doesn't
 * stand.
 */
export function pickedItems(
  items: readonly DoPickItem[],
  picked: readonly string[],
  many?: DoMany
): Picked {
  if (many === undefined && picked.length > 1) {
    return { problem: "one" };
  }
  if (new Set(picked).size !== picked.length) {
    return { problem: "twice" };
  }
  const byKey = new Map(items.map((item) => [item.key, item]));
  const chosen: DoPickItem[] = [];
  for (const key of picked) {
    const item = byKey.get(key);
    if (item === undefined) {
      return { problem: "gone" };
    }
    if (item.unavailable !== undefined) {
      return { problem: "unavailable" };
    }
    chosen.push(item);
  }
  return {
    items:
      many === "any"
        ? items.filter((item) => picked.includes(item.key))
        : chosen,
  };
}

/** Whether `value` is one bit: a power of two a number holds exactly. */
const oneBit = (value: number): boolean =>
  Number.isSafeInteger(value) &&
  value > 0 &&
  (BigInt(value) & (BigInt(value) - 1n)) === 0n;

/**
 * The entry's own mistakes in a flags field's bits: none given, a value
 * that isn't a single bit, or a bit given twice.
 */
export function flagsProblems(bits: readonly DoChoice[]): string[] {
  if (bits.length === 0) {
    return ["no flags"];
  }
  const problems: string[] = [];
  const seen = new Set<number>();
  for (const { value } of bits) {
    if (!oneBit(value)) {
      problems.push(`${value} isn't one bit`);
    } else if (seen.has(value)) {
      problems.push(`bit ${value} twice`);
    }
    seen.add(value);
  }
  return problems;
}

/** The body's value for the flags ticked: the bitwise OR of their bits. */
export const flagsValue = (
  bits: readonly DoChoice[],
  ticked: readonly number[]
): bigint =>
  bits
    .filter((bit) => ticked.includes(bit.value))
    .reduce((all, bit) => all | BigInt(bit.value), 0n);

/**
 * The wallets that sign in one co-signing role, or why there are none
 * yet: a wallet the role doesn't offer, one picked twice, entry 0's own,
 * or a pick the chain wouldn't take as it stands.
 */
type SignerWallets =
  | { readonly wallets: readonly Hex[] }
  | {
      readonly problem: "notOffered" | "twice" | "entryZero" | "incomplete";
    };

const lower = (wallet: Hex): Hex => wallet.toLowerCase() as Hex;

/** Wallets ascending, as the draft lists a role's (same-length hex). */
const ascending = (wallets: readonly Hex[]): Hex[] =>
  [...wallets].sort((a, b) => (a < b ? -1 : Number(a > b)));

/**
 * The wallets that sign in `signer`'s role, ascending, as the draft names
 * them. With no `pick`, every wallet `wallets` offers but entry 0's own.
 * With one, the wallets `picked`, which must each be offered, picked
 * once, not entry 0's, and complete together (`pick.complete`): the
 * screen asks for no draft until this gives wallets.
 */
export function signerWallets(
  signer: DoSigner,
  picked: readonly Hex[],
  entryZero: Hex,
  body: DoBody,
  reads: unknown
): SignerWallets {
  const zero = lower(entryZero);
  const offered = signer.wallets(body, reads).map(lower);
  if (signer.pick === undefined) {
    return { wallets: ascending(offered.filter((w) => w !== zero)) };
  }
  const chosen = picked.map(lower);
  if (chosen.some((w) => w === zero)) {
    return { problem: "entryZero" };
  }
  if (chosen.some((w) => !offered.includes(w))) {
    return { problem: "notOffered" };
  }
  if (new Set(chosen).size !== chosen.length) {
    return { problem: "twice" };
  }
  return signer.pick.complete(chosen, body, reads)
    ? { wallets: ascending(chosen) }
    : { problem: "incomplete" };
}
