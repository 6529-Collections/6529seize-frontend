import type { Hex } from "viem";

import type { DoBody, DoPickItem } from "./entry";
import type { Typed } from "./fieldValues";
import { pickKey } from "./picks";
import type { FormField } from "./form";
import { flagsTyped } from "./kinds";
import { amountScale } from "./leafValues";
import { exactAmount } from "./units";

/** What turning a value back into typing needs. */
export interface TypedContext {
  /** The network's currency (GET /v1/ops). */
  readonly currency: Hex | null;
  /**
   * The items a pick field offers now, by its path ("grantees[].who");
   * null where it offers none, the entry's items being its own mistake.
   */
  readonly picks: (path: string) => readonly DoPickItem[] | null;
}

/**
 * A body value as the person would have typed it, so that a value the
 * screen starts with (the entry's prefill, a link's values, what a pick
 * sets) is read and checked exactly as typing it would be (fieldValues.ts
 * bodyOf). A value that can't be what the field takes gives nothing typed,
 * and the field asks for it.
 */

const DAY_MS = 86_400_000;
const ADDRESS_WORD = /^0x0{24}([0-9a-f]{40})$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;

const lowerText = (value: unknown): string | null =>
  typeof value === "string" ? value.toLowerCase() : null;

/** A whole number, signed, from a body value: a safe number, a bigint or its digits. */
function whole(value: unknown): bigint | null {
  if (typeof value === "bigint") {
    return value;
  }
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  return typeof value === "string" && /^-?\d{1,78}$/.test(value)
    ? BigInt(value)
    : null;
}

/** A wallet's address from itself or its 32-byte word. */
function addressOf(value: unknown): string | null {
  const text = lowerText(value);
  if (text === null) {
    return null;
  }
  if (ADDRESS.test(text)) {
    return text;
  }
  return ADDRESS_WORD.exec(text)?.[1] === undefined
    ? null
    : `0x${text.slice(26)}`;
}

/**
 * A UTC date (and time) as a date field takes it: to the minute, or to
 * the second where the time has seconds. Null for a time with part of a
 * second, which a date field can't show, so the field asks for it rather
 * than sign another time.
 */
function dateText(ms: number, withTime: boolean): string | null {
  const iso = new Date(ms).toISOString();
  if (!withTime) {
    return iso.slice(0, 10);
  }
  if (ms % 1000 !== 0) {
    return null;
  }
  return iso.slice(17, 19) === "00" ? iso.slice(0, 16) : iso.slice(0, 19);
}

function dateTyped(kind: "day" | "timeS" | "timeMs", value: unknown): Typed {
  const n = whole(value);
  if (n === null || n < 0n) {
    return null;
  }
  const scale = { day: DAY_MS, timeS: 1000, timeMs: 1 }[kind];
  const ms = Number(n) * scale;
  return Number.isSafeInteger(ms) && ms <= 8_640_000_000_000_000
    ? dateText(ms, kind !== "day")
    : null;
}

function accountTyped(value: unknown): Typed {
  const text = lowerText(value);
  if (text === null) {
    return null;
  }
  return addressOf(text) ?? (WORD.test(text) ? text : null);
}

type AccountKinds = NonNullable<
  Extract<FormField["how"], { kind: "account" }>["kinds"]
>;

/**
 * An account whose kind the body writes beside it: the kind given says
 * whether the value is a wallet or an identity's ID; with none given yet,
 * the value says.
 */
function kindedTyped(value: unknown, kinds: AccountKinds, body: DoBody): Typed {
  const kind = whole(body[kinds.field]);
  if (kind === null) {
    return accountTyped(value);
  }
  if (kinds.wallet !== undefined && kind === BigInt(kinds.wallet)) {
    return addressOf(value);
  }
  const text = lowerText(value);
  return kinds.identity !== undefined &&
    kind === BigInt(kinds.identity) &&
    text !== null &&
    WORD.test(text)
    ? text
    : null;
}

function amountTyped(
  field: FormField,
  value: unknown,
  body: DoBody,
  currency: Hex | null
): Typed {
  const n = whole(value);
  const { how } = field;
  if (n === null || how.kind !== "amount") {
    return null;
  }
  const scale = amountScale(how, body, currency);
  return scale === null ? null : exactAmount(n, scale.places);
}

function opCode(value: unknown): string | null {
  const n = whole(value);
  return n === null || n < 0n || n > 0xffffn
    ? null
    : `0x${n.toString(16).padStart(4, "0")}`;
}

/** A single invalid code invalidates the entire selection. */
export function opsTyped(value: unknown): Typed {
  if (!Array.isArray(value)) {
    return opCode(value);
  }
  const codes = Array.from(value, opCode);
  return codes.every((code) => code !== null) ? codes : null;
}

/**
 * The item a pick value names, by its key: only where one item has that
 * value. Where two do (the same work in two classes, say), the value alone
 * can't say which, and the person picks.
 */
function pickTyped(field: FormField, value: unknown, ctx: TypedContext): Typed {
  if (value === undefined) {
    return null;
  }
  const items = ctx.picks(field.path) ?? [];
  const keyOf = (one: unknown): string | null => {
    const want = pickKey(one);
    const named = items.filter((i) => pickKey(i.value) === want);
    const [only] = named;
    return named.length === 1 && only !== undefined ? only.key : null;
  };
  if (field.how.kind === "pick" && field.how.many !== undefined) {
    if (!Array.isArray(value)) {
      return null;
    }
    const keys = (value as readonly unknown[]).map(keyOf);
    return keys.every((key) => key !== null) ? keys : null;
  }
  return keyOf(value);
}

function leafTyped(
  field: FormField,
  value: unknown,
  body: DoBody,
  ctx: TypedContext
): Typed {
  const { how } = field;
  const { currency } = ctx;
  switch (how.kind) {
    case "yesNo":
      return value === true || whole(value) === 1n;
    case "ops":
      return opsTyped(value);
    case "document": {
      const cid = lowerText(value);
      return cid !== null && /^0x[0-9a-f]+$/.test(cid) && cid !== "0x"
        ? { kept: cid as Hex }
        : null;
    }
    case "pick":
      return pickTyped(field, value, ctx);
    case "flags":
      return flagsTyped(value, how);
    // A file is read in the page, never given as a value.
    case "file":
      return null;
    case "wallet":
      return addressOf(value);
    case "identity":
      return accountTyped(value);
    case "account":
      return how.kinds === undefined
        ? accountTyped(value)
        : kindedTyped(value, how.kinds, body);
    case "amount":
      return amountTyped(field, value, body, currency);
    case "number":
    case "choice":
      return whole(value)?.toString() ?? null;
    case "day":
    case "timeS":
    case "timeMs":
      return dateTyped(how.kind, value);
    case "text":
      // An encoded field's body value is its bytes, never the text typed.
      return typeof value === "string" && how.bytes === undefined
        ? value
        : null;
    case "handle":
    case "word":
      return typeof value === "string" ? value : null;
    // Never typed: the screen sets a fixed field, and a struct or a list
    // is typed field by field (typedOf).
    case "fixed":
    case "struct":
    case "list":
      return null;
  }
}

/** What would have been typed for `value` in `field`. */
export function typedOf(
  field: FormField,
  value: unknown,
  body: DoBody,
  ctx: TypedContext
): Typed {
  if (field.fields !== undefined) {
    const own =
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as DoBody)
        : {};
    return Object.fromEntries(
      field.fields.map((inner) => [
        inner.name,
        typedOf(inner, own[inner.name], own, ctx),
      ])
    );
  }
  if (field.item !== undefined) {
    const item = field.item;
    return Array.isArray(value)
      ? value.map((row) => typedOf(item, row, body, ctx))
      : [];
  }
  return leafTyped(field, value, body, ctx);
}

/**
 * The typed form for `values` (a body, or part of one): each named field
 * that the form shows, as it would have been typed. Fields the form
 * doesn't show are left out. `body` is the whole body the values sit in,
 * where an amount reads the asset another field names.
 */
export function typedFrom(
  fields: readonly FormField[],
  values: DoBody,
  ctx: TypedContext,
  body: DoBody = values
): Record<string, Typed> {
  const out: Record<string, Typed> = {};
  for (const field of fields) {
    if (Object.hasOwn(values, field.name)) {
      out[field.name] = typedOf(field, values[field.name], body, ctx);
    }
  }
  return out;
}
