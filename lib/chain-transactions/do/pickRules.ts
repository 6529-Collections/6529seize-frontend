import type { Hex } from "viem";

import type { CeType } from "@/lib/chain/codec/schema";

import type { DoBody, DoChoice, DoMany, DoPickItem, DoSigner } from "./entry";

/**
 * The rules a /transactions/do screen holds an entry's picks to while it
 * runs, where what the entry gives comes from its reads or the person and
 * can't be checked before (entries.test.ts checks the rest): a pick's
 * items, a flags field's bits, and the wallets picked to co-sign.
 */

/**
 * The entry's own mistakes in the items a pick or a file field offers:
 * an item with no key, a key two items share, an item of a pick of several
 * that sets other fields or carries what it `found`, an item that carries
 * `found` where its field can't take it, or, given the field's `fills`
 * ([] where it has none), an item that sets a field its field doesn't
 * fill, which the form shows. The screen refuses such a field as a mistake
 * in the entry, never as the person's.
 *
 * `foundTakes` says whether the field can take an item's `found`
 * (`takesFound`).
 */
export function pickItemsProblems(
  items: readonly DoPickItem[],
  many: DoMany | undefined,
  fills: readonly string[] | undefined,
  foundTakes: boolean
): string[] {
  const problems: string[] = [];
  const keys = new Set<string>();
  for (const item of items) {
    if (item.key === "") {
      problems.push("an item with no key");
    } else if (item.key.trim() !== item.key) {
      problems.push("an item key starts or ends with whitespace");
    } else if (keys.has(item.key)) {
      problems.push(`key ${item.key} twice`);
    }
    keys.add(item.key);
    if (many !== undefined && item.found !== undefined) {
      problems.push(`${item.key}: carries found in a pick of several`);
    } else if (!foundTakes && item.found !== undefined) {
      problems.push(`${item.key}: carries found where its field can't take it`);
    }
    if (many !== undefined && item.sets !== undefined) {
      problems.push(`${item.key}: sets other fields in a pick of several`);
    } else if (fills !== undefined) {
      problems.push(
        ...Object.keys(item.sets ?? {})
          .filter((name) => !fills.includes(name))
          .map(
            (name) => `${item.key}: sets ${name}, which its field doesn't fill`
          )
      );
    }
  }
  return problems;
}

/**
 * Whether a pick or file field can take what its items found
 * (`DoPickItem.found`): only at the body's top (`top`), picking one, and,
 * for a pick, with no `read` of its own, whose result `found` holds under
 * the field's name already. `found` goes under the field's name alone, so
 * a field nested in a list has one name for all its rows, and one row's
 * wallet stands for every row's; in a struct, its name can be another
 * field's at the top. A file field's `read`, which turns its text into
 * items, is no such read.
 */
export function takesFound(
  field: {
    readonly kind: "pick" | "file";
    readonly many?: DoMany | undefined;
    readonly read?: unknown;
  },
  top: boolean
): boolean {
  return (
    top &&
    field.many === undefined &&
    (field.kind === "file" || field.read === undefined)
  );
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
 * stand. Nothing picked gives no items, for a pick of one too: that
 * field isn't filled in yet, and the caller takes it so, never as a pick
 * that stands.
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
 * How many bits a flags field of `type` holds: a uint's size (a u8's is
 * 8); none for any other type, so every bit is too big for it.
 */
export const flagsWidth = (type: CeType): number =>
  type.kind === "uint" ? type.bits : 0;

/**
 * The entry's own mistakes in a flags field's bits: none given, a value
 * that isn't a single bit (zero, negative, not a whole number, or past a
 * number's exact range), a bit given twice, or, given the field's `width`
 * in bits (a u8's is 8), a bit the field can't hold.
 */
export function flagsProblems(
  bits: readonly DoChoice[],
  width?: number
): string[] {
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
    } else if (width !== undefined && BigInt(value) >= 1n << BigInt(width)) {
      problems.push(`bit ${value} doesn't fit ${width} bits`);
    }
    seen.add(value);
  }
  return problems;
}

/**
 * The body's value for the flags ticked: the bitwise OR of their bits, in
 * bigint. Null where a value ticked isn't one of `bits`: the screen never
 * drops a flag it doesn't know.
 */
export function flagsValue(
  bits: readonly DoChoice[],
  ticked: readonly number[]
): bigint | null {
  const known = new Set(bits.map((bit) => bit.value));
  if (!ticked.every((value) => known.has(value))) {
    return null;
  }
  return ticked.reduce((all, value) => all | BigInt(value), 0n);
}

/** A whole number as a bigint, a safe integer or decimal digits; else null. */
function wholeOf(value: unknown): bigint | null {
  if (typeof value === "bigint") {
    return value;
  }
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d{1,40}$/.test(value)) {
    return BigInt(value);
  }
  return null;
}

/**
 * The flags a body's value ticks, from `bits` in their order: a whole
 * number of at least zero, as a bigint, a number or decimal digits. Null
 * where it isn't one, or sets a bit that isn't one of `bits`. A link's
 * value (`DoEntry.preset`) that gives null is refused as the link's;
 * one an entry fills in itself (`prefill`) is the entry's mistake.
 */
export function flagsTicked(
  bits: readonly DoChoice[],
  value: unknown
): number[] | null {
  const whole = wholeOf(value);
  if (whole === null || whole < 0n) {
    return null;
  }
  const ticked = bits
    .map((bit) => bit.value)
    .filter((bit) => (whole & BigInt(bit)) !== 0n);
  return flagsValue(bits, ticked) === whole ? ticked : null;
}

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
 * them. With no `pick`, every wallet `wallets` offers but entry 0's own,
 * each once, however often and in whatever case it is offered: a wallet
 * listed twice signs once. With one, the wallets `picked`, which must
 * each be offered, picked once, not entry 0's, and complete together
 * (`pick.complete`): the screen asks for no draft until this gives
 * wallets.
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
    return {
      wallets: ascending([...new Set(offered)].filter((w) => w !== zero)),
    };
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
