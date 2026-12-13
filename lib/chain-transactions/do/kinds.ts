import type { CeType } from "@/lib/chain/codec/schema";

import { whole } from "../typedValues";

import type { DoChoice, DoPickItem, DoSay } from "./entry";
import type { Parsed, Typed } from "./fieldValues";
import type { FormField } from "./form";
import { EMPTY, intValue } from "./leafValues";
import { flagsProblems, flagsValue } from "./pickRules";
import { pickedOf } from "./picks";

/**
 * Two kinds of field, read here over the rules the screen runs
 * (pickRules.ts, fileItems.ts): flags, ticks that set one bit each, and a
 * file, read in the page and offered as a pick's items are. The screen
 * reads every other kind in fieldValues.ts and leafValues.ts.
 */

export type FlagsHow = Extract<FormField["how"], { kind: "flags" }>;
export type FileHow = Extract<FormField["how"], { kind: "file" }>;

/**
 * What a file field holds: the file's name; the items read from it, or
 * why it can't be read; and the keys picked, in the order picked.
 */
export type FileTyped = {
  readonly name: string;
  readonly picked: readonly string[];
} & ({ readonly items: readonly DoPickItem[] } | { readonly problem: DoSay });

/**
 * The entry's own mistake, never the person's: the field refuses, as a
 * pick whose items share a key does, and nothing is signed.
 */
const MISTAKE: Parsed = {
  problem: { words: "transactions.doScreen.cantFill" },
};

/**
 * How a flags value that isn't a whole number of zero or more is ticked:
 * as no bit's value, so the field refuses it.
 */
const NOT_FLAGS = "not flags";

/**
 * Whether a flags field's bits are the entry's mistake (pickRules.ts
 * flagsProblems): none, or not each one power of two, once.
 */
export function badBits(bits: readonly DoChoice[]): boolean {
  return flagsProblems(bits).length > 0;
}

/** Whether a bit is too big for the field: a uint holds its size, else none. */
const tooWide = (bits: readonly DoChoice[], type: CeType): boolean => {
  const width = BigInt(type.kind === "uint" ? type.bits : 0);
  return bits.some(({ value }) => BigInt(value) >= 1n << width);
};

/**
 * The bitwise OR of the bits ticked (each bit's value, in decimal), as the
 * field's type takes it; nothing ticked is 0. Bits that aren't each one
 * bit once, or a bit the field can't hold, are the entry's mistake. So is
 * a tick that isn't one of the bits, which only a value the screen starts
 * from can give (the entry's prefill, a pick's sets): it is refused, never
 * dropped.
 */
export function flagsOf(typed: Typed, how: FlagsHow, type: CeType): Parsed {
  const { bits } = how;
  if (badBits(bits) || tooWide(bits, type)) {
    return MISTAKE;
  }
  const ticked: readonly Typed[] = Array.isArray(typed) ? typed : [];
  const values = bits.map((bit) => bit.value);
  if (!ticked.every((tick) => values.some((v) => String(v) === tick))) {
    return MISTAKE;
  }
  const on = values.filter((v) => ticked.includes(String(v)));
  return { value: intValue(type, flagsValue(bits, on)) };
}

/**
 * A flags value as ticked: each bit it has set, in decimal, lowest first.
 * A bit the field's list doesn't have stays ticked, and a value that isn't
 * a whole number of zero or more is ticked as no bit at all, so the field
 * refuses either (flagsOf) rather than start from less than it was given.
 */
export function flagsTyped(value: unknown, _how: FlagsHow): Typed {
  const n = whole(value);
  if (n === null) {
    return [NOT_FLAGS];
  }
  const ticked: string[] = [];
  for (let bit = 1n; bit <= n; bit <<= 1n) {
    if ((n & bit) !== 0n) {
      ticked.push(bit.toString());
    }
  }
  return ticked;
}

/** Whether `typed` is a file field's: the file chosen, its items or its words. */
export const isFileTyped = (typed: Typed): typed is FileTyped =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "picked" in typed &&
  ("items" in typed || "problem" in typed);

/**
 * The items picked from a file field's file, read as a pick's are
 * (pickedOf): nothing until a file is chosen, and a file that can't be
 * read gives its words, so nothing from it can be signed.
 */
export function fileOf(typed: Typed, how: FileHow, _at: string): Parsed {
  if (!isFileTyped(typed)) {
    return EMPTY;
  }
  return "problem" in typed
    ? { problem: typed.problem }
    : pickedOf(typed.picked, typed.items, how.many);
}
