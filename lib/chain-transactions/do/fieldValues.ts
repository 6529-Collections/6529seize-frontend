import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import {
  encodeCe,
  sortSetEntries,
  toHex,
  zeroValue,
} from "@/lib/chain/codec/ce";
import type { CeType } from "@/lib/chain/codec/schema";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";

import type { DoBody, DoPickItem, DoSay } from "./entry";
import type { FormField } from "./form";
import { fileOf, flagsOf, textBytesOf, wordOf, type FileTyped } from "./kinds";
import { takesFound } from "./pickRules";
import { pickedOf } from "./picks";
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
  /**
   * The items a pick field offers now, by its place; null where the
   * entry's items are its own mistake (pickRules.ts pickItemsProblems),
   * so the field offers none.
   */
  readonly picks: (at: string) => readonly DoPickItem[] | null;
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
      /** What the item picked carries for the entry (DoPickItem `found`). */
      readonly found?: unknown;
      /** A value it writes in a field beside it: an account's kind. */
      readonly beside?: { readonly field: string; readonly value: number };
    }
  | { readonly problem: DoSay }
  | { readonly waiting: true }
  | { readonly empty: true };

/**
 * Where a field's value goes in the body: its place ("grantees.0.id"),
 * and whether it is one of the body's own fields, with no struct or list
 * row above it (`top`).
 */
interface Place {
  readonly at: string;
  readonly top: boolean;
}

/** One leaf field's reading. */
function leafOf(
  field: FormField,
  typed: Typed,
  { at, top }: Place,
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
      return pickedOf(
        typed,
        ctx.picks(at),
        how.many,
        how.fills ?? [],
        takesFound(how, top)
      );
    case "flags":
      return flagsOf(typed, how, type);
    case "file":
      return fileOf(typed, how, top);
    case "wallet":
      return withText(typed, (text) => walletOf(text, type));
    case "identity":
      return withText(typed, (text) => identityOf(text, ctx));
    case "account":
      return withText(typed, (text) => accountOf(text, type, how, ctx));
    case "amount":
      return withText(typed, (text) =>
        amountOf(text, { ...field, how }, body, ctx)
      );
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
    case "word":
      return withText(typed, wordOf);
    case "text":
    case "handle": {
      const { kind } = how;
      const bytes = how.kind === "text" ? how.bytes : undefined;
      // Only spaces is nothing typed. Text is signed as typed, its spaces
      // too (entry.ts DoField); a handle is read without them.
      if (typeof typed !== "string" || typed.trim() === "") {
        return EMPTY;
      }
      const text = kind === "handle" ? typed.trim() : typed;
      return bytes === undefined
        ? textValue(kind, text, type)
        : textBytesOf(text, bytes, type);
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
  /**
   * What the items picked carry for the entry (DoPickItem `found`), by
   * their field's name, read from the items each time as `sets` is.
   */
  readonly found: Readonly<Record<string, unknown>>;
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
  readonly found: Record<string, unknown>;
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
  if (type.kind === "optional") {
    // One left empty is written as its type's zero, as the codec writes it.
    return value === undefined || value === null
      ? zeroValue(type.inner)
      : ceOf(type.inner, value);
  }
  return value;
}

/**
 * A set's items in the codec's order, without repeats: rows the codec
 * writes the same way are one row, as an optional left empty and one set
 * to its type's zero are.
 */
export function setOrder(type: CeType, items: readonly unknown[]): unknown[] {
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
    if (found === undefined) {
      return [];
    }
    const key = toHex(encodeCe(type.item, ce));
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [found.value];
  });
}

/** Sets with fixed fields need the final values before the codec can sort them. */
export function hasFixed(field: FormField): boolean {
  return (
    field.how.kind === "fixed" ||
    field.fields?.some(hasFixed) === true ||
    (field.item !== undefined && hasFixed(field.item))
  );
}

/** Read each row in the order the codec takes when all values are available. */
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
  const unread = () =>
    walk.problems.size + walk.waiting.length + walk.empty.length;
  const before = unread();
  const values = rows.map((row, i) =>
    valueOf(item, row, { at: `${at}.${i}`, top: false }, siblings, walk)
  );
  // Rows not all read (one empty, waiting or with a problem) have no order
  // the codec takes yet; nothing is sent until they are.
  return unread() === before && !hasFixed(item)
    ? setOrder(field.type, values)
    : values;
}

/**
 * Fields read in order: the rest; then amounts whose asset or places
 * another field gives (places given as a number need no other field);
 * then those the body may hide. Fields of one turn are read in the
 * body's order. The form refuses an amount whose field comes later
 * (form.ts).
 */
export const readOrder = (field: FormField): number => {
  const { how } = field;
  if (how.when !== undefined) {
    return 2;
  }
  return how.kind === "amount" &&
    (how.asset !== undefined ||
      (how.decimals !== undefined && "field" in how.decimals))
    ? 1
    : 0;
};

/**
 * A struct's fields, each read in order into its own record (`out`): the
 * body's own fields, or those of the struct at `parent`.
 */
function structOf(
  fields: readonly FormField[],
  typed: Typed,
  walk: Walk,
  out: Record<string, unknown>,
  parent?: string
): Record<string, unknown> {
  const own = recordOf(typed);
  const ordered = [...fields].sort((a, b) => readOrder(a) - readOrder(b));
  for (const inner of ordered) {
    const place: Place =
      parent === undefined
        ? { at: inner.name, top: true }
        : { at: `${parent}.${inner.name}`, top: false };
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
 * body gives it (`otherwise`), and shows nothing. At the body's top,
 * `when` and `otherwise` see what the items picked set as well, as the
 * change will have it (doAsk.ts withPickSets): a field the body may hide
 * is read after every other (`readOrder`), so each pick the body can't
 * hide has set its fields by then. The fixed fields aren't there, and
 * can't be: each is set from the finished body, this field's value
 * included, only when the change is asked for, and is left out where its
 * own `when` hides it.
 */
function valueOf(
  field: FormField,
  typed: Typed,
  place: Place,
  siblings: Record<string, unknown>,
  walk: Walk
): unknown {
  const { at } = place;
  const { when, otherwise } = field.how;
  if (when !== undefined) {
    const seen = place.top ? { ...siblings, ...walk.sets } : siblings;
    if (!when(seen)) {
      walk.hidden.push(at);
      return otherwise(seen);
    }
  }
  if (field.fields !== undefined) {
    return structOf(field.fields, typed, walk, {}, at);
  }
  if (field.item !== undefined) {
    return rowsOf({ ...field, item: field.item }, typed, at, siblings, walk);
  }
  return leafValue(field, typed, place, siblings, walk);
}

/**
 * What the item picked sets and carries, noted for the body; false where
 * the pick sits inside a struct or a list row, which is refused: a pick's
 * sets name body fields, and what its item carries goes under its field's
 * name, so only a pick at the top of the body can have either.
 */
function notePicked(
  field: FormField,
  read: { readonly sets?: DoBody; readonly found?: unknown },
  { at, top }: Place,
  walk: Walk
): boolean {
  if (read.sets === undefined && read.found === undefined) {
    return true;
  }
  if (!top) {
    walk.problems.set(at, { words: "transactions.doScreen.cantFill" });
    return false;
  }
  Object.assign(walk.sets, read.sets ?? {});
  if (read.found !== undefined) {
    walk.found[field.name] = read.found;
  }
  return true;
}

/**
 * A leaf field's value, with its document, its pick's sets and what its
 * item carries, and the kind it writes beside it noted on the way.
 */
function leafValue(
  field: FormField,
  typed: Typed,
  place: Place,
  siblings: Record<string, unknown>,
  walk: Walk
): unknown {
  const { at } = place;
  const read = leafOf(field, typed, place, siblings, walk.ctx);
  if ("value" in read) {
    if (read.doc !== undefined) {
      walk.docs.push(read.doc);
    }
    if (read.beside !== undefined) {
      siblings[read.beside.field] = read.beside.value;
    }
    if (!notePicked(field, read, place, walk)) {
      return undefined;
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
    found: {},
    hidden: [],
  };
  structOf(fields, typed, walk, walk.body);
  return {
    body: walk.body,
    problems: walk.problems,
    waiting: walk.waiting,
    empty: walk.empty,
    docs: walk.docs,
    sets: walk.sets,
    found: walk.found,
    hidden: walk.hidden,
  };
}
