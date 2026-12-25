import type { Hex } from "viem";

import type {
  CeType,
  IntType,
  ListType,
  SetType,
  StructType,
  UintType,
} from "@/lib/chain/codec/schema";
import { typedWord } from "@/lib/chain-transactions/do/typedWord";
import type { OpRecord } from "@/lib/chain-transactions/opRecords";

import {
  channelIdOf,
  MODEL_REGISTER_BODY,
  modelIdOf,
  type ModelRegisterBody,
} from "./ops";
import { readProvider, type ProviderFacts, type Read } from "./reads";

/**
 * The choices 6529 AI's screens offer where the chain has no list read: a
 * model or a channel by its ID, from the transactions this browser signed
 * (opRecords.ts) or pasted; and which of an identity's wallets is a
 * provider. A choice is only a starting point: each screen reads the
 * chosen model, channel or provider before any wallet signs.
 */

/**
 * A 32-byte ID as pasted: 64 hex digits after 0x, any case, spaces around,
 * by the one rule every field that takes such a value reads it by
 * (lib/chain-transactions/do/typedWord.ts).
 */
export const pastedId = (text: string): Hex | null => typedWord(text);

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const hexOf = (value: unknown, bytes: number | null): Hex | null => {
  if (
    typeof value !== "string" ||
    value.length % 2 !== 0 ||
    !/^0x[0-9a-fA-F]*$/.test(value)
  ) {
    return null;
  }
  return bytes === null || value.length === 2 + 2 * bytes
    ? (value.toLowerCase() as Hex)
    : null;
};

function wholeOf(value: unknown, bits: number, signed: boolean): bigint | null {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^-?\d{1,78}$/.test(text)) {
    return null;
  }
  const n = BigInt(text);
  const size = BigInt(bits);
  const [min, max] = signed
    ? [-(1n << (size - 1n)), (1n << (size - 1n)) - 1n]
    : [0n, (1n << size) - 1n];
  return n < min || n > max ? null : n;
}

/**
 * A value of a signed body as this browser keeps it (integers in decimal,
 * bytes in hex, as the wallet signed them) turned back into the codec's
 * value of `type`; null for one that isn't of the type.
 */
export function valueFromSigned(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return integerFromSigned(type, value);
    case "bool":
      return typeof value === "boolean" ? value : null;
    case "address":
      return hexOf(value, 20);
    case "bytesN":
      return hexOf(value, type.size);
    case "bytes": {
      const hex = hexOf(value, null);
      return hex !== null && hex.length <= 2 + 2 * type.max ? hex : null;
    }
    case "string":
      return typeof value === "string" ? value : null;
    case "optional":
      return valueFromSigned(type.inner, value);
    case "list":
    case "set":
      return listFromSigned(type, value);
    case "struct":
      return structFromSigned(type, value);
  }
}

/** Integers up to 32 bits as numbers, wider ones as bigints, as the codec takes them. */
function integerFromSigned(type: UintType | IntType, value: unknown): unknown {
  const n = wholeOf(value, type.bits, type.kind === "int");
  if (n === null) {
    return null;
  }
  return type.bits <= 32 ? Number(n) : n;
}

function listFromSigned(type: ListType | SetType, value: unknown): unknown {
  if (!Array.isArray(value) || value.length > type.max) {
    return null;
  }
  const items = value.map((item) => valueFromSigned(type.item, item));
  return items.includes(null) ? null : items;
}

function structFromSigned(type: StructType, value: unknown): unknown {
  if (!isRecord(value)) {
    return null;
  }
  const out: Record<string, unknown> = {};
  for (const [name, inner] of type.fields) {
    const field = valueFromSigned(inner, value[name]);
    if (field === null) {
      return null;
    }
    out[name] = field;
  }
  return out;
}

/** A model or a channel this browser knows of, from the transaction that named it. */
interface KeptPick {
  readonly id: Hex;
  /** The transaction it comes from, and when this browser signed it. */
  readonly txId: Hex;
  readonly signedAt: number;
}

const byWallet = (records: readonly OpRecord[], wallet: string) =>
  records.filter((r) => !r.replaced && r.from === wallet.toLowerCase());

/** The first of each ID, so newest first as the records are. */
function unique(picks: readonly KeptPick[]): KeptPick[] {
  const seen = new Set<string>();
  return picks.filter((p) => {
    if (seen.has(p.id)) {
      return false;
    }
    seen.add(p.id);
    return true;
  });
}

/**
 * The models `wallet` listed from this browser: each MODEL_REGISTER it
 * signed here names its entry by its whole listing (ops.ts modelIdOf).
 */
export function keptModels(
  records: readonly OpRecord[],
  wallet: string
): KeptPick[] {
  const picks: KeptPick[] = [];
  for (const r of byWallet(records, wallet)) {
    if (r.op !== "MODEL_REGISTER") {
      continue;
    }
    const body = valueFromSigned(MODEL_REGISTER_BODY, r.body);
    if (body !== null) {
      picks.push({
        id: modelIdOf(body as ModelRegisterBody),
        txId: r.txId,
        signedAt: r.signedAt,
      });
    }
  }
  return unique(picks);
}

/** The channel a kept CHANNEL_OPEN, CHANNEL_CLAIM or CHANNEL_CLOSE_COOP names. */
function channelOfRecord(r: OpRecord): Hex | null {
  if (r.op === "CHANNEL_OPEN") {
    return channelIdOf(r.txId);
  }
  const named = r.body["channelId"];
  return (r.op === "CHANNEL_CLAIM" || r.op === "CHANNEL_CLOSE_COOP") &&
    typeof named === "string"
    ? pastedId(named)
    : null;
}

/**
 * The channels `wallet` used from this browser: those it opened (each
 * CHANNEL_OPEN names its channel by its own ID), and those it claimed from
 * or closed.
 */
export function keptChannels(
  records: readonly OpRecord[],
  wallet: string
): KeptPick[] {
  const picks: KeptPick[] = [];
  for (const r of byWallet(records, wallet)) {
    const id = channelOfRecord(r);
    if (id !== null) {
      picks.push({ id, txId: r.txId, signedAt: r.signedAt });
    }
  }
  return unique(picks);
}

/** Each of an identity's wallets with its provider record, or none. */
interface ProviderWallet {
  readonly wallet: Hex;
  readonly provider: Read<ProviderFacts>;
}

/** Reads each wallet's provider record, in the identity's order. */
export const readProviderWallets = (
  wallets: readonly Hex[],
  signal?: AbortSignal
): Promise<ProviderWallet[]> =>
  Promise.all(
    wallets.map(async (each) => {
      const wallet = each.toLowerCase() as Hex;
      return { wallet, provider: await readProvider(wallet, signal) };
    })
  );
