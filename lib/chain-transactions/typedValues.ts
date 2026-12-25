import type { PinnedTypes } from "@/lib/chain-identity/typedDataTypes";

/**
 * EIP-712 values as a draft's check reads them (checkedDraft.ts): whole
 * numbers, exact keys and fields, each value as it compares, and each as
 * the node writes it.
 *
 * Part of the draft check: only lib/chain-transactions/ imports it; a
 * screen imports checkedDraft or flow.
 */

export type Fields = readonly {
  readonly name: string;
  readonly type: string;
}[];

export const isRecord = (
  value: unknown
): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const lower = (value: string): string => value.toLowerCase();

/** A whole number as the typed data carries it, else null. */
export function whole(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  if (typeof value === "bigint") {
    return value >= 0n ? value : null;
  }
  return typeof value === "string" && /^\d{1,78}$/.test(value)
    ? BigInt(value)
    : null;
}

/** A signed whole number as the typed data carries it, else null. */
function signedWhole(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? BigInt(value) : null;
  }
  if (typeof value === "bigint") {
    return value;
  }
  return typeof value === "string" && /^-?\d{1,78}$/.test(value)
    ? BigInt(value)
    : null;
}

export const exactKeys = (value: unknown, fields: Fields): boolean =>
  isRecord(value) &&
  Object.keys(value).length === fields.length &&
  fields.every(({ name }) => Object.hasOwn(value, name));

export const sameFields = (list: unknown, want: Fields): boolean =>
  Array.isArray(list) &&
  list.length === want.length &&
  want.every(
    (field, index) =>
      isRecord(list[index]) &&
      list[index]["name"] === field.name &&
      list[index]["type"] === field.type
  );

/**
 * A value of an EIP-712 type as it compares: integers in decimal, bytes in
 * lower case, structs by their fields in order, lists item by item; null
 * for a value that isn't of its type.
 */
export function canonValue(
  type: string,
  value: unknown,
  types: PinnedTypes
): string | null {
  if (type.endsWith("[]")) {
    if (!Array.isArray(value)) {
      return null;
    }
    const items = value.map((item) =>
      canonValue(type.slice(0, -2), item, types)
    );
    return items.includes(null) ? null : `[${items.join(",")}]`;
  }
  const struct = types[type];
  if (struct !== undefined) {
    if (!exactKeys(value, struct)) {
      return null;
    }
    const items = struct.map(({ name, type: inner }) =>
      canonValue(inner, (value as Record<string, unknown>)[name], types)
    );
    return items.includes(null) ? null : `{${items.join(",")}}`;
  }
  return canonScalar(type, value);
}

/** Hex of `digits` digits after 0x, any length when null; even either way. */
const hexOf = (value: unknown, digits: number | null): value is string =>
  typeof value === "string" &&
  /^0x[0-9a-fA-F]*$/.test(value) &&
  value.length % 2 === 0 &&
  (digits === null || value.length === 2 + digits);

/** canonValue for the named types that take no size. */
const NAMED: Readonly<Record<string, (value: unknown) => string | null>> = {
  address: (value) => (hexOf(value, 40) ? lower(value) : null),
  bytes: (value) => (hexOf(value, null) ? lower(value) : null),
  string: (value) => (typeof value === "string" ? JSON.stringify(value) : null),
  bool: (value) => (typeof value === "boolean" ? String(value) : null),
};

/** canonValue for a type that isn't a list or a struct. */
function canonScalar(type: string, value: unknown): string | null {
  const uint = /^uint(\d+)$/.exec(type);
  if (uint) {
    const n = whole(value);
    return n !== null && n < 1n << BigInt(uint[1] ?? "0") ? n.toString() : null;
  }
  const int = /^int(\d+)$/.exec(type);
  if (int) {
    const n = signedWhole(value);
    const room = 1n << BigInt(Number(int[1] ?? "1") - 1);
    return n !== null && n >= -room && n < room ? n.toString() : null;
  }
  const fixed = /^bytes(\d+)$/.exec(type);
  if (fixed) {
    return hexOf(value, Number(fixed[1]) * 2) ? lower(value) : null;
  }
  const named = NAMED[type];
  return named === undefined ? null : named(value);
}

/** A value of an EIP-712 type as the node writes it, for the page's copy. */
export function nodeValue(
  type: string,
  value: unknown,
  types: PinnedTypes
): unknown {
  if (type.endsWith("[]")) {
    return (value as unknown[]).map((item) =>
      nodeValue(type.slice(0, -2), item, types)
    );
  }
  const struct = types[type];
  if (struct !== undefined) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      struct.map(({ name, type: inner }) => [
        name,
        nodeValue(inner, record[name], types),
      ])
    );
  }
  const uint = /^uint(\d+)$/.exec(type);
  if (uint) {
    const n = whole(value) ?? 0n;
    return Number(uint[1]) <= 32 ? Number(n) : n.toString();
  }
  const int = /^int(\d+)$/.exec(type);
  if (int) {
    const n = signedWhole(value) ?? 0n;
    return Number(int[1]) <= 32 ? Number(n) : n.toString();
  }
  if (type === "string" || type === "bool") {
    return value;
  }
  return lower(String(value));
}
