import type { CeType } from "@/lib/chain/codec/schema";

import type { DoPickItem, DoSay } from "./entry";
import type { Parsed, Typed } from "./fieldValues";
import type { FormField } from "./form";
import { EMPTY, intValue } from "./leafValues";
import { flagsProblems, flagsTicked, flagsValue } from "./pickRules";
import { pickedOf } from "./picks";

/**
 * Two kinds of field, read here over the rules the screen runs
 * (pickRules.ts, picks.ts): flags, ticks that set one bit each, and a
 * file, read in the page (fileItems.ts) and offered as a pick's items are.
 * The screen reads every other kind in fieldValues.ts and leafValues.ts.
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
 * How a value the field's bits can't make is ticked: as no bit's value,
 * so the field refuses it rather than start from less than it was given.
 */
const NOT_FLAGS = "not flags";

/** How many bits the field holds: a uint's size; none for any other type. */
const widthOf = (type: CeType): number =>
  type.kind === "uint" ? type.bits : 0;

/**
 * The bitwise OR of the bits ticked (each bit's value, in decimal), as the
 * field's type takes it (pickRules.ts flagsValue); nothing ticked is 0.
 * Bits that aren't each one bit once, or a bit the field can't hold, are
 * the entry's mistake (flagsProblems). So is a tick that isn't one of the
 * bits, which only a value the form starts from can give: it is refused,
 * never dropped.
 */
export function flagsOf(typed: Typed, how: FlagsHow, type: CeType): Parsed {
  const { bits } = how;
  if (flagsProblems(bits, widthOf(type)).length > 0) {
    return MISTAKE;
  }
  const byTick = new Map(bits.map((bit) => [String(bit.value), bit.value]));
  const ticked: readonly Typed[] = Array.isArray(typed) ? typed : [];
  const value = flagsValue(
    bits,
    ticked.map(
      (tick) =>
        (typeof tick === "string" ? byTick.get(tick) : undefined) ?? Number.NaN
    )
  );
  return value === null ? MISTAKE : { value: intValue(type, value) };
}

/**
 * A body's flags value as ticked (pickRules.ts flagsTicked): each of the
 * field's bits it sets, in decimal. A value that isn't a whole number of
 * zero or more, or that sets a bit the field doesn't have, is ticked as no
 * bit at all, so the field refuses it (flagsOf).
 */
export function flagsTyped(value: unknown, how: FlagsHow): Typed {
  const ticked = flagsTicked(how.bits, value);
  return ticked === null ? [NOT_FLAGS] : ticked.map(String);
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
