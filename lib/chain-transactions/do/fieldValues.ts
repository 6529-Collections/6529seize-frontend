import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import { sortSetEntries } from "@/lib/chain/codec/ce";
import type { CeType } from "@/lib/chain/codec/schema";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import { addressWord } from "@/lib/chain-identity/state";
import { docCid } from "@/lib/chain-waves/docs";

import { checksumOk, handleOf, parseAmount, plainAmount } from "../send";

import type { DoBody, DoSay } from "./entry";
import type { FormField } from "./form";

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
 * among the pick's items), its value, and the other body fields choosing
 * it fills in.
 */
export interface PickOffer {
  readonly key?: string;
  readonly value: unknown;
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
    }
  | { readonly problem: DoSay }
  | { readonly waiting: true }
  | { readonly empty: true };

const EMPTY: Parsed = { empty: true };
const WAITING: Parsed = { waiting: true };

const say = (
  words: string,
  values?: Readonly<Record<string, string | number>>
): Parsed => ({
  problem: {
    words: words as MessageKey,
    ...(values === undefined ? {} : { values }),
  },
});

const P = "transactions.doScreen.problem";

const isDocTyped = (typed: Typed): typed is DocTyped =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "bytes" in typed;

const isDocKept = (typed: Typed): typed is DocKept =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "kept" in typed;

const textOf = (typed: Typed): string =>
  typeof typed === "string" ? typed.trim() : "";

/** An integer as the body takes it for `type`. */
const intValue = (type: CeType, n: bigint): number | string =>
  (type.kind === "uint" || type.kind === "int") && type.bits <= 32
    ? Number(n)
    : n.toString();

/** The range an integer type holds. */
function intRange(type: CeType): { readonly min: bigint; readonly max: bigint } {
  if (type.kind === "int") {
    const half = 1n << BigInt(type.bits - 1);
    return { min: -half, max: half - 1n };
  }
  const bits = type.kind === "uint" ? type.bits : 256;
  return { min: 0n, max: (1n << BigInt(bits)) - 1n };
}

/**
 * A whole number typed, within the type's range and the field's. `show`
 * writes a limit as the person reads it (an amount of $fake6529 in
 * $fake6529, not its base units).
 */
function wholeNumber(
  text: string,
  type: CeType,
  limits: { readonly min?: bigint; readonly max?: bigint },
  show: (n: bigint) => string = (n) => n.toString()
): Parsed {
  const plain = text.replace(/,/g, "");
  if (!/^-?\d{1,78}$/.test(plain)) {
    return say(`${P}.whole`);
  }
  const n = BigInt(plain);
  const range = intRange(type);
  const min = limits.min !== undefined && limits.min > range.min ? limits.min : range.min;
  const max = limits.max !== undefined && limits.max < range.max ? limits.max : range.max;
  if (n < min) {
    return say(`${P}.atLeast`, { min: show(min) });
  }
  if (n > max) {
    return say(`${P}.atMost`, { max: show(max) });
  }
  return { value: intValue(type, n) };
}

/** An amount of the network's currency as the person reads it. */
const currencyText = (units: bigint): string => `${plainAmount(units)} $fake6529`;

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;
const TIME_S = /^(\d{2}):(\d{2}):(\d{2})$/;

/** A date typed as YYYY-MM-DD, or with a time, read as UTC; null if not one. */
function utcMs(text: string, withTime: boolean): number | null {
  const [day = "", time, extra] = text.split("T");
  const date = DATE.exec(day);
  if (date === null || extra !== undefined || withTime !== (time !== undefined)) {
    return null;
  }
  const clock =
    time === undefined ? ["", "0", "0", "0"] : (TIME.exec(time) ?? TIME_S.exec(time));
  if (clock === null) {
    return null;
  }
  const [, y, mo, d] = date;
  const [, h = "0", mi = "0", s = "0"] = clock;
  const ms = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s)
  );
  const back = new Date(ms);
  return back.getUTCDate() === Number(d) && back.getUTCMonth() === Number(mo) - 1
    ? ms
    : null;
}

function dateValue(
  kind: "day" | "timeS" | "timeMs",
  text: string,
  type: CeType
): Parsed {
  const ms = utcMs(text, kind !== "day");
  if (ms === null) {
    return say(kind === "day" ? `${P}.date` : `${P}.dateTime`);
  }
  let n: bigint;
  if (kind === "day") {
    n = BigInt(Math.floor(ms / DAY_MS));
  } else if (kind === "timeS") {
    n = BigInt(Math.floor(ms / 1000));
  } else {
    n = BigInt(ms);
  }
  const { min, max } = intRange(type);
  return n < min || n > max ? say(`${P}.dateRange`) : { value: intValue(type, n) };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ID = /^0x[0-9a-fA-F]{64}$/;
const ZERO_ADDRESS = /^0x0{40}$/;

/** A wallet's address as the body takes it: itself, or its 32-byte word. */
const walletValue = (address: string, type: CeType): Hex => {
  const lower = address.toLowerCase() as Hex;
  return type.kind === "address" ? lower : addressWord(lower);
};

function walletOf(text: string, type: CeType): Parsed {
  if (!ADDRESS.test(text)) {
    return say(`${P}.wallet`);
  }
  if (!checksumOk(text)) {
    return say("transactions.send.to.checksum");
  }
  if (ZERO_ADDRESS.test(text)) {
    return say("transactions.send.to.zero");
  }
  return { value: walletValue(text, type) };
}

/** An identity, by handle or by its 64-digit ID, as its ID. */
function identityOf(text: string, ctx: ValueContext): Parsed {
  if (ID.test(text)) {
    const answer = ctx.lookup(text);
    if (answer?.accountKind === undefined) {
      return WAITING;
    }
    return answer.accountKind === null
      ? say(`${P}.noIdentity`)
      : { value: text.toLowerCase() };
  }
  const handle = handleOf(text);
  if (handle === null) {
    return say(`${P}.identity`);
  }
  const found = ctx.lookup(text)?.handle;
  if (found === undefined) {
    return WAITING;
  }
  if (found === "unknown") {
    return say("transactions.send.to.handleUnanswered");
  }
  return found === null
    ? say("transactions.send.to.noHandle", { handle: `@${handle}` })
    : { value: found.principalId.toLowerCase() };
}

/** An identity or a wallet, as the person chooses: a handle, an ID or an address. */
function accountOf(text: string, type: CeType, ctx: ValueContext): Parsed {
  if (ADDRESS.test(text)) {
    return walletOf(text, type);
  }
  if (!ID.test(text) && handleOf(text) === null) {
    return say(`${P}.account`);
  }
  return identityOf(text, ctx);
}

/** An amount of the network's currency (18 places), or a whole count of units. */
function amountOf(
  text: string,
  type: CeType,
  how: Extract<FormField["how"], { kind: "amount" }>,
  body: DoBody,
  ctx: ValueContext
): Parsed {
  const asset = how.asset === undefined ? ctx.currency : body[how.asset];
  if (typeof asset !== "string") {
    return WAITING;
  }
  const limits = {
    ...(how.min === undefined ? {} : { min: how.min }),
    ...(how.max === undefined ? {} : { max: how.max }),
  };
  if (ctx.currency === null || asset.toLowerCase() !== ctx.currency) {
    return wholeNumber(text, type, { min: 1n, ...limits });
  }
  const read = parseAmount(text);
  if ("problem" in read) {
    return { problem: { words: read.problem } };
  }
  return wholeNumber(read.units.toString(), type, limits, currencyText);
}

const utf8Length = (text: string): number =>
  new TextEncoder().encode(text).length;

function textValue(kind: "text" | "handle", text: string, type: CeType): Parsed {
  if (kind === "handle") {
    const handle = handleOf(text);
    return handle === null ? say(`${P}.handle`) : { value: handle };
  }
  const max = type.kind === "string" ? type.max : Infinity;
  return utf8Length(text) > max ? say(`${P}.tooLong`, { max }) : { value: text };
}

/** Kinds of transaction, by code ("0x0901"); a set's sorted, without repeats. */
function opsOf(typed: Typed, type: CeType): Parsed {
  const many = type.kind === "list" || type.kind === "set";
  const texts = Array.isArray(typed) ? typed.map(textOf) : [textOf(typed)];
  const codes = [
    ...new Set(
      texts.filter((t) => /^0x[0-9a-f]{4}$/i.test(t)).map((t) => Number(t))
    ),
  ].sort((a, b) => a - b);
  if (codes.length === 0) {
    return EMPTY;
  }
  if (many) {
    return { value: codes };
  }
  return codes.length === 1 ? { value: codes[0] } : say(`${P}.pickOne`);
}

/** A stable key for a value, bigints included. */
export const pickKey = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    typeof v === "bigint" ? `${v.toString()}n` : v
  );

/**
 * What tells a pick's items apart: the key its entry gives it, else its
 * value with what it sets. Never the value alone: two items with the same
 * value that set different fields are different choices.
 */
export const itemKey = (item: PickOffer): string =>
  // Temporary: remove this fallback once DoPickItem's `key` is required.
  item.key ?? pickKey([item.value, item.sets ?? null]);

/** A key two of a pick's items share, or null when each is its own. */
export function sharedKey(items: readonly PickOffer[]): string | null {
  const seen = new Set<string>();
  for (const item of items) {
    const key = itemKey(item);
    if (seen.has(key)) {
      return key;
    }
    seen.add(key);
  }
  return null;
}

/** A document: one already kept, or a file or text given now. */
function documentOf(typed: Typed): Parsed {
  if (isDocKept(typed)) {
    return { value: typed.kept };
  }
  return isDocTyped(typed) && typed.bytes.length > 0
    ? { value: docCid(typed.bytes), doc: typed.bytes }
    : EMPTY;
}

/**
 * The item picked, by its key, with what it sets. A pick whose items
 * share a key is the entry's mistake, and the field refuses.
 */
function pickedOf(typed: Typed, items: readonly PickOffer[]): Parsed {
  if (sharedKey(items) !== null) {
    return { problem: { words: "transactions.doScreen.cantFill" } };
  }
  const key = textOf(typed);
  if (key === "") {
    return EMPTY;
  }
  const item = items.find((i) => itemKey(i) === key);
  if (item === undefined) {
    return say(`${P}.pickOne`);
  }
  return item.sets === undefined
    ? { value: item.value }
    : { value: item.value, sets: item.sets };
}

/** A typed field's reading: empty when nothing is typed. */
const withText = (typed: Typed, read: (text: string) => Parsed): Parsed => {
  const text = textOf(typed);
  return text === "" ? EMPTY : read(text);
};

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
      return documentOf(typed);
    case "pick":
      return pickedOf(typed, ctx.picks(at));
    case "wallet":
      return withText(typed, (text) => walletOf(text, type));
    case "identity":
      return withText(typed, (text) => identityOf(text, ctx));
    case "account":
      return withText(typed, (text) => accountOf(text, type, ctx));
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
}

interface Walk {
  readonly ctx: ValueContext;
  readonly body: Record<string, unknown>;
  readonly problems: Map<string, DoSay>;
  readonly waiting: string[];
  readonly empty: string[];
  readonly docs: Uint8Array[];
  readonly sets: Record<string, unknown>;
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
  siblings: DoBody,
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
  const values = rows.map((row, i) => valueOf(item, row, `${at}.${i}`, siblings, walk));
  return setOrder(field.type, values);
}

/** One field's value, a struct's and a list's included; undefined when not read. */
function valueOf(
  field: FormField,
  typed: Typed,
  at: string,
  siblings: DoBody,
  walk: Walk
): unknown {
  if (field.fields !== undefined) {
    const own = recordOf(typed);
    const out: Record<string, unknown> = {};
    for (const inner of field.fields) {
      out[inner.name] = valueOf(inner, own[inner.name] ?? null, `${at}.${inner.name}`, out, walk);
    }
    return out;
  }
  if (field.item !== undefined) {
    return rowsOf({ ...field, item: field.item }, typed, at, siblings, walk);
  }
  return leafValue(field, typed, at, siblings, walk);
}

/** A leaf field's value, its document and its pick's sets noted on the way. */
function leafValue(
  field: FormField,
  typed: Typed,
  at: string,
  siblings: DoBody,
  walk: Walk
): unknown {
  const read = leafOf(field, typed, at, siblings, walk.ctx);
  if ("value" in read) {
    if (read.doc !== undefined) {
      walk.docs.push(read.doc);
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
 * amount whose asset another field names is read after the others.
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
  };
  const later = (f: FormField) => f.how.kind === "amount" && f.how.asset !== undefined;
  for (const field of [...fields.filter((f) => !later(f)), ...fields.filter(later)]) {
    const value = valueOf(field, typed[field.name] ?? null, field.name, walk.body, walk);
    if (value !== undefined) {
      walk.body[field.name] = value;
    }
  }
  return {
    body: walk.body,
    problems: walk.problems,
    waiting: walk.waiting,
    empty: walk.empty,
    docs: walk.docs,
    sets: walk.sets,
  };
}
