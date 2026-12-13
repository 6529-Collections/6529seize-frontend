import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import { sortSetEntries } from "@/lib/chain/codec/ce";
import type { CeType } from "@/lib/chain/codec/schema";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";

import type { DoBody, DoMany, DoSay } from "./entry";
import type { FormField } from "./form";
import { fileOf, flagsOf, type FileTyped } from "./kinds";
import {
  accountOf,
  amountOf,
  dateValue,
  documentOf,
  EMPTY,
  identityOf,
  isDocKept,
  isDocTyped,
  opsOf,
  P,
  say,
  textOf,
  textValue,
  walletOf,
  wholeNumber,
  withText,
} from "./leafValues";

/**
 * What the person typed or picked, field by field, and the body it makes.
 * The form keeps only what was typed (`Typed`); the body is always read
 * from it here, so a value the screen starts with (prefill, a link's
 * values, a pick's `sets`) is turned into what would have been typed
 * (`typedOf`) and checked the same way as anything typed.
 *
 * Body values are as the draft request takes them (send.ts transferAsk):
 * integers up to 32 bits as numbers and wider ones as decimal strings,
 * addresses and bytes as lowercase hex, a wallet in a 32-byte field as its
 * address word, a tick as 1 or 0 (or true and false for a bool).
 */

/** A document as the person gave it: a file's bytes, or pasted text's. */
export interface DocTyped {
  readonly name: string | null;
  readonly bytes: Uint8Array;
}

/** A document the body already names, kept as it is. */
export interface DocKept {
  readonly kept: Hex;
}

export type Typed =
  | string
  | boolean
  | null
  | DocTyped
  | DocKept
  | FileTyped
  | readonly Typed[]
  | { readonly [name: string]: Typed };

/** What a typed handle, or a typed 64-digit ID, is; undefined while asked. */
export interface AccountAnswer {
  readonly handle?: ChainIdentity | "unknown" | null;
  readonly accountKind?: "identity" | "shared" | null;
}

/** What reading a body needs besides what was typed. */
export interface ValueContext {
  /** The network's currency (GET /v1/ops). */
  readonly currency: Hex | null;
  /** What a typed handle or ID is, as the screen has looked it up. */
  readonly lookup: (text: string) => AccountAnswer | undefined;
  /** The items a pick field offers now, by its place. */
  readonly picks: (at: string) => readonly PickOffer[];
}

/**
 * One item a pick offers, as reading the body needs it: its key (unique
 * among the pick's items), its value, why it can't be picked now if it
 * can't, and the other body fields choosing it fills in.
 */
export interface PickOffer {
  readonly key: string;
  readonly value: unknown;
  readonly unavailable?: DoSay;
  readonly sets?: DoBody;
}

/**
 * A field's reading: its body value; or a problem in words; or `waiting`
 * while a lookup it needs is asked; or `empty` when nothing is typed.
 */
export type Parsed =
  | {
      readonly value: unknown;
      readonly doc?: Uint8Array;
      /** What the item picked sets in other fields. */
      readonly sets?: DoBody;
      /** A value it writes in a field beside it: an account's kind. */
      readonly beside?: { readonly field: string; readonly value: number };
    }
  | { readonly problem: DoSay }
  | { readonly waiting: true }
  | { readonly empty: true };

/** A stable key for a value, bigints included. */
export const pickKey = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "bigint" ? `${v.toString()}n` : v
  );

/** A key two of a pick's items share, or null when each is its own. */
export function sharedKey(items: readonly PickOffer[]): string | null {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.key)) {
      return item.key;
    }
    seen.add(item.key);
  }
  return null;
}

/** The keys a pick holds: one, or several in the order picked. */
const keysOf = (typed: Typed): string[] => {
  if (Array.isArray(typed)) {
    return (typed as readonly Typed[]).map(textOf).filter((key) => key !== "");
  }
  const key = textOf(typed);
  return key === "" ? [] : [key];
};

/**
 * The items picked, by their keys, and what they set: one item, or
 * several (`many`) listed in the items' order ("any") or in the order
 * picked ("ordered"). A pick whose items share a key is the entry's
 * mistake, and the field refuses; so is an item of several that sets
 * another field. An item that can't be picked now says why.
 */
export function pickedOf(
  typed: Typed,
  items: readonly PickOffer[],
  many: DoMany | undefined
): Parsed {
  if (sharedKey(items) !== null) {
    return { problem: { words: "transactions.doScreen.cantFill" } };
  }
  const keys = keysOf(typed);
  if (keys.length === 0) {
    return EMPTY;
  }
  const picked = keys.map((key) => items.find((item) => item.key === key));
  const gone = picked.some((item) => item === undefined);
  const chosen = picked.filter((item) => item !== undefined);
  const blocked = chosen.find((item) => item.unavailable !== undefined);
  if (gone || (many === undefined && chosen.length > 1)) {
    return say(`${P}.pickOne`);
  }
  if (blocked?.unavailable !== undefined) {
    return { problem: blocked.unavailable };
  }
  if (many === undefined) {
    const [item] = chosen;
    if (item === undefined) {
      return EMPTY;
    }
    return item.sets === undefined
      ? { value: item.value }
      : { value: item.value, sets: item.sets };
  }
  if (chosen.some((item) => item.sets !== undefined)) {
    return { problem: { words: "transactions.doScreen.cantFill" } };
  }
  const listed =
    many === "ordered" ? chosen : items.filter((item) => chosen.includes(item));
  return { value: listed.map((item) => item.value) };
}

/** One leaf field's reading. */
function leafOf(
  field: FormField,
  typed: Typed,
  at: string,
  body: DoBody,
  ctx: ValueContext
): Parsed {
  const { how, type } = field;
  switch (how.kind) {
    case "yesNo": {
      const on = typed === true;
      return { value: type.kind === "bool" ? on : Number(on) };
    }
    case "ops":
      return opsOf(typed, type);
    case "document":
      return documentOf(typed, how.empty === true);
    case "pick":
      return pickedOf(typed, ctx.picks(at), how.many);
    case "flags":
      return flagsOf(typed, how, type);
    case "file":
      return fileOf(typed, how, at);
    case "wallet":
      return withText(typed, (text) => walletOf(text, type));
    case "identity":
      return withText(typed, (text) => identityOf(text, ctx));
    case "account":
      return withText(typed, (text) => accountOf(text, type, how, ctx));
    case "amount":
      return withText(typed, (text) => amountOf(text, type, how, body, ctx));
    case "number":
      return withText(typed, (text) => wholeNumber(text, type, how));
    case "day":
    case "timeS":
    case "timeMs": {
      const { kind } = how;
      return withText(typed, (text) => dateValue(kind, text, type));
    }
    case "choice":
      return withText(typed, (text) =>
        how.choices.some((c) => String(c.value) === text)
          ? { value: Number(text) }
          : say(`${P}.pickOne`)
      );
    case "text":
    case "handle": {
      const { kind } = how;
      return withText(typed, (text) => textValue(kind, text, type));
    }
    // Read field by field (valueOf), or set by the screen.
    case "fixed":
    case "struct":
    case "list":
      return EMPTY;
  }
}

/** What reading a body found: the body, and each field's problem or wait. */
export interface BodyReading {
  readonly body: Readonly<Record<string, unknown>>;
  /** Problems in words, by the field's place ("grantees.0.id"). */
  readonly problems: ReadonlyMap<string, DoSay>;
  /** Fields still waiting for a lookup, by place. */
  readonly waiting: readonly string[];
  /** Fields that must be filled and aren't, by place. */
  readonly empty: readonly string[];
  /** The documents the body names that the store must get before the draft. */
  readonly docs: readonly Uint8Array[];
  /**
   * What the items picked set in other body fields, read from the items
   * themselves each time, so the body always matches the pick.
   */
  readonly sets: DoBody;
  /** Fields the body says aren't typed (`when`), set from it instead. */
  readonly hidden: readonly string[];
}

interface Walk {
  readonly ctx: ValueContext;
  readonly body: Record<string, unknown>;
  readonly problems: Map<string, DoSay>;
  readonly waiting: string[];
  readonly empty: string[];
  readonly docs: Uint8Array[];
  readonly sets: Record<string, unknown>;
  readonly hidden: string[];
}

const recordOf = (typed: Typed): Readonly<Record<string, Typed>> =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  !isDocTyped(typed) &&
  !isDocKept(typed)
    ? (typed as Readonly<Record<string, Typed>>)
    : {};

/** CE values for sorting a set: wide integers as bigint, as the codec takes them. */
function ceOf(type: CeType, value: unknown): unknown {
  if ((type.kind === "uint" || type.kind === "int") && type.bits > 32) {
    return BigInt(String(value));
  }
  if (type.kind === "struct") {
    const record = value as Readonly<Record<string, unknown>>;
    return Object.fromEntries(
      type.fields.map(([name, inner]) => [name, ceOf(inner, record[name])])
    );
  }
  if (type.kind === "list" || type.kind === "set") {
    return (value as readonly unknown[]).map((v) => ceOf(type.item, v));
  }
  return type.kind === "optional" ? ceOf(type.inner, value) : value;
}

/** A set's items in the codec's order, without repeats. */
function setOrder(type: CeType, items: readonly unknown[]): unknown[] {
  if (type.kind !== "set") {
    return [...items];
  }
  const keyed = items.map((value) => ({ value, ce: ceOf(type.item, value) }));
  const sorted = sortSetEntries(
    type.item,
    keyed.map((k) => k.ce)
  );
  const seen = new Set<string>();
  return sorted.flatMap((ce) => {
    const found = keyed.find((k) => k.ce === ce);
    const key = pickKey(found?.value);
    if (found === undefined || seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [found.value];
  });
}

/** A list's rows, each read as its item, in the order the codec takes. */
function rowsOf(
  field: FormField & { readonly item: FormField },
  typed: Typed,
  at: string,
  siblings: Record<string, unknown>,
  walk: Walk
): unknown[] {
  const { item } = field;
  const rows = Array.isArray(typed) ? (typed as readonly Typed[]) : [];
  if (field.maxItems !== undefined && rows.length > field.maxItems) {
    walk.problems.set(at, {
      words: `${P}.tooMany` as MessageKey,
      values: { max: field.maxItems },
    });
  }
  const values = rows.map((row, i) =>
    valueOf(item, row, `${at}.${i}`, siblings, walk)
  );
  return setOrder(field.type, values);
}

/**
 * Fields read in order: the rest; then amounts whose asset or places
 * another field gives; then those the body may hide.
 */
const readOrder = (field: FormField): number => {
  const { how } = field;
  if (how.when !== undefined) {
    return 2;
  }
  return how.kind === "amount" &&
    (how.asset !== undefined || how.decimals !== undefined)
    ? 1
    : 0;
};

/** A struct's fields, each read in order into its own record. */
function structOf(
  fields: readonly FormField[],
  typed: Typed,
  at: string,
  walk: Walk,
  out: Record<string, unknown> = {}
): Record<string, unknown> {
  const own = recordOf(typed);
  const ordered = [...fields].sort((a, b) => readOrder(a) - readOrder(b));
  for (const inner of ordered) {
    const place = at === "" ? inner.name : `${at}.${inner.name}`;
    const value = valueOf(inner, own[inner.name] ?? null, place, out, walk);
    if (value !== undefined) {
      out[inner.name] = value;
    }
  }
  return out;
}

/**
 * One field's value, a struct's and a list's included; undefined when not
 * read. A field the body says isn't typed (`when`) takes the value the
 * body gives it (`otherwise`), and shows nothing.
 */
function valueOf(
  field: FormField,
  typed: Typed,
  at: string,
  siblings: Record<string, unknown>,
  walk: Walk
): unknown {
  const { when, otherwise } = field.how;
  if (when !== undefined && !when(siblings)) {
    walk.hidden.push(at);
    return otherwise(siblings);
  }
  if (field.fields !== undefined) {
    return structOf(field.fields, typed, at, walk);
  }
  if (field.item !== undefined) {
    return rowsOf({ ...field, item: field.item }, typed, at, siblings, walk);
  }
  return leafValue(field, typed, at, siblings, walk);
}

/**
 * A leaf field's value, with its document, its pick's sets and the kind
 * it writes beside it noted on the way.
 */
function leafValue(
  field: FormField,
  typed: Typed,
  at: string,
  siblings: Record<string, unknown>,
  walk: Walk
): unknown {
  const read = leafOf(field, typed, at, siblings, walk.ctx);
  if ("value" in read) {
    if (read.doc !== undefined) {
      walk.docs.push(read.doc);
    }
    if (read.beside !== undefined) {
      siblings[read.beside.field] = read.beside.value;
    }
    if (read.sets !== undefined) {
      // A pick's sets name body fields, so only a pick at the top of the
      // body can set them; one inside a struct or a list row is refused.
      if (at.includes(".")) {
        walk.problems.set(at, { words: "transactions.doScreen.cantFill" });
        return undefined;
      }
      Object.assign(walk.sets, read.sets);
    }
    return read.value;
  }
  if ("problem" in read) {
    walk.problems.set(at, read.problem);
  } else if ("waiting" in read) {
    walk.waiting.push(at);
  } else if (!field.optional && field.how.kind !== "fixed") {
    walk.empty.push(at);
  }
  return undefined;
}

/**
 * The body `typed` makes for `fields`, and what stands in its way. An
 * amount whose asset another field names is read after the others, and a
 * field the body may hide after those.
 */
export function bodyOf(
  fields: readonly FormField[],
  typed: Readonly<Record<string, Typed>>,
  ctx: ValueContext
): BodyReading {
  const walk: Walk = {
    ctx,
    body: {},
    problems: new Map(),
    waiting: [],
    empty: [],
    docs: [],
    sets: {},
    hidden: [],
  };
  structOf(fields, typed, "", walk, walk.body);
  return {
    body: walk.body,
    problems: walk.problems,
    waiting: walk.waiting,
    empty: walk.empty,
    docs: walk.docs,
    sets: walk.sets,
    hidden: walk.hidden,
  };
}
