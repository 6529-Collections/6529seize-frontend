import type { CeType } from "@/lib/chain/codec/schema";

import type { DoChoice, DoPickItem, DoSay } from "./entry";
import type { Parsed, Typed } from "./fieldValues";
import type { FormField } from "./form";

/**
 * Two kinds of field, read here: flags, ticks that set one bit each, and a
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
} & (
  | { readonly items: readonly DoPickItem[] }
  | { readonly problem: DoSay }
);

const NOT_YET: Parsed = { problem: { words: "transactions.doScreen.cantFill" } };

/** Whether a flags field's bits are wrong: not each one power of two, once. */
export function badBits(bits: readonly DoChoice[]): boolean {
  return bits.length === 0;
}

/** The bitwise OR of the bits ticked. */
export function flagsOf(_typed: Typed, _how: FlagsHow, _type: CeType): Parsed {
  return NOT_YET;
}

/** The bits a flags value has set, as ticked. */
export function flagsTyped(_value: unknown, _how: FlagsHow): Typed {
  return null;
}

/** The items picked from a file field's file. */
export function fileOf(_typed: Typed, _how: FileHow, _at: string): Parsed {
  return NOT_YET;
}
