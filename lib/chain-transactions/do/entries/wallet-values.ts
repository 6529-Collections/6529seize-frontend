import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import type { CeType, StructType, ValueOf } from "@/lib/chain/codec/schema";
import type { Say } from "@/lib/chain-transactions/send";
import { isRecord, whole } from "@/lib/chain-transactions/typedValues";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import type { RuleMember } from "@/lib/chain-transactions/wallet/policyRules";
import { refusalWords } from "@/lib/chain-transactions/wallet/refusals";
import type { WalletRulesRead } from "@/lib/chain-transactions/wallet/walletRules";

import type { DoBody, DoContext, DoField, DoSay } from "../entry";

/**
 * The values the wallet group's /transactions/do screens share (wallet.ts,
 * wallet-shared.ts and wallet-permissions.ts): a body as the codec takes
 * it, the fixed fields a guard applies, and a few words for times and
 * members.
 */

/** A field that doesn't hold a value of its type yet. */
const MISSING = Symbol("missing");

/** Hex digits after 0x; a whole number of bytes is checked by length. */
const HEX = /^0x[0-9a-fA-F]*$/;

/** A whole number of `bits`: a number up to 32 bits, else a bigint. */
function uintValue(bits: number, value: unknown): unknown {
  const n = whole(value);
  if (n === null || n >= 1n << BigInt(bits)) {
    return MISSING;
  }
  return bits <= 32 ? Number(n) : n;
}

/** Hex of whole bytes, `size` of them when given, in lower case. */
function hexValue(size: number | null, value: unknown): unknown {
  return typeof value === "string" &&
    HEX.test(value) &&
    value.length % 2 === 0 &&
    (size === null || value.length === 2 + 2 * size)
    ? value.toLowerCase()
    : MISSING;
}

/** A list of `item`, each as the codec takes it. */
function listValue(item: CeType, value: unknown): unknown {
  if (!Array.isArray(value)) {
    return MISSING;
  }
  const items = value.map((one: unknown) => codecValue(item, one));
  return items.includes(MISSING) ? MISSING : items;
}

/** A struct, field by field, as the codec takes it. */
function structValue(type: StructType, value: unknown): unknown {
  if (!isRecord(value)) {
    return MISSING;
  }
  const out: Record<string, unknown> = {};
  for (const [name, field] of type.fields) {
    const read = codecValue(field, value[name]);
    if (read === MISSING) {
      return MISSING;
    }
    out[name] = read;
  }
  return out;
}

/** `value` as the codec takes a value of `type`, or MISSING. */
function codecValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
      return uintValue(type.bits, value);
    case "bool":
      return typeof value === "boolean" ? value : MISSING;
    case "address":
      return hexValue(20, value);
    case "bytesN":
      return hexValue(type.size, value);
    case "bytes":
      return hexValue(null, value);
    case "list":
    case "set":
      return listValue(type.item, value);
    case "optional":
      return value === undefined || value === null
        ? undefined
        : codecValue(type.inner, value);
    case "struct":
      return structValue(type, value);
    case "int":
    case "string":
      // No body here has a signed whole number or text.
      return MISSING;
  }
}

/** The body as `type`'s value; null while a field doesn't hold one yet. */
export function bodyAs<B extends StructType>(
  type: B,
  body: DoBody
): ValueOf<B> | null {
  const value = codecValue(type, body);
  return value === MISSING ? null : (value as ValueOf<B>);
}

/**
 * The body with its fixed fields set as the screen sets them before the
 * draft, so a guard judges the body that is signed.
 */
export function withFixed<R>(
  fields: Readonly<Record<string, DoField<R>>>,
  body: DoBody,
  reads: R,
  ctx: DoContext
): DoBody {
  const out: Record<string, unknown> = { ...body };
  for (const [name, field] of Object.entries(fields)) {
    if (field.kind === "fixed") {
      out[name] = field.value(body, reads, ctx);
    }
  }
  return out;
}

/** A wallet check's line, as a screen's words. */
export const said = (say: Say | null): DoSay | null => {
  if (say === null) {
    return null;
  }
  return say.values === undefined
    ? { words: say.key }
    : { words: say.key, values: say.values };
};

export const time = (ms: number) => ({ kind: "time", ms }) as const;

const WORD = /^0x[0-9a-fA-F]{64}$/;
export const isWord = (value: string): boolean => WORD.test(value);

/** An address as a 32-byte word: twelve zero bytes, then the address. */
export const addressWord = (address: string): Hex =>
  `0x${"00".repeat(12)}${address.slice(2).toLowerCase()}`;

/** A member in a sentence: its short address, else its place. */
export const memberText = (member: RuleMember): string =>
  member.address === null
    ? `#${member.index + 1}`
    : shortAddress(member.address);

/** The chain's own words for a refusal of `op`, by its name. */
const refusedAs = (op: string, name: string): DoSay => ({
  words: refusalWords(op, name),
});

/** The first of the nonce lanes a lock and a recovery take (walletOps.ts). */
const SAFETY_LANE = 8;

/** What a screen of a wallet's own rules reads: them, and who signs. */
interface OwnRules {
  /** Null for a wallet with no rules; "unknown" when they didn't read. */
  readonly rules: WalletRulesRead | null | "unknown";
  /** The connected wallet, lowercase; null before one is connected. */
  readonly wallet: Hex | null;
  /** How long a looser change waits (GET /v1/ops); null when unread. */
  readonly policyDelayMs: number | null;
  /**
   * The rule version at the head (GET /v1/ops); null when unread, which
   * the timing judges as the later rules (policyChange.ts `stopWaits`).
   */
  readonly ruleVersion: number | null;
}

/** The rules couldn't be read, so the change can't be checked. */
const UNREAD: DoSay = { words: "transactions.do.member.unread" };

const signersOf = (wallet: Hex | null): readonly string[] =>
  wallet === null ? [] : [wallet];

export type { OwnRules };
export { refusedAs, SAFETY_LANE, signersOf, UNREAD };
