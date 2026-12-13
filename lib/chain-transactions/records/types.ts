import type { Hex } from "viem";

import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";

/**
 * The shapes each group of operations gives the shared transaction
 * record (records/index.ts): the words of its sentence, how each body
 * field shows in its details, and why the chain refused one.
 *
 * Every operation has three phrases, by its name as GET /v1/ops lists it:
 * `transactions.records.{OP}.label` (the record's title), `.did` (what it
 * did, after who did it: "claimed a handle") and `.ask` (what was asked:
 * "claim a handle"). A type whose body says more adds variants,
 * `.did.{variant}` and `.ask.{variant}`, with values from the body.
 */

/** Where an operation's words live: one file per group of the Transactions page. */
export type RecordGroup =
  | "base"
  | "identity"
  | "money"
  | "waves"
  | "assets"
  | "validators";

/**
 * A part of a sentence or a detail: text as it stands, an account named by
 * its handle, or a phrase with values of its own ("until {time}").
 */
export type RecordPart =
  | string
  | { readonly account: Hex }
  | {
      readonly words: MessageKey;
      readonly values?: Readonly<Record<string, RecordPart>>;
    };

/** A variant of the sentence and its values. */
export interface RecordSay {
  readonly variant: string;
  readonly values: Readonly<Record<string, RecordPart>>;
}

/**
 * How a body field shows in a record's details:
 * - hidden: a version the chain checks, a proof or a hash; never shown;
 * - account: a wallet, or an identity or shared wallet by its handle;
 * - id: an ID, short, with the whole one on hover;
 * - amount: $fake6529, from its 18 places; units: a token's count of
 *   base units, "1,250 units";
 * - money: an amount of the asset the body names (`asset`): $fake6529
 *   where that is the network's currency, else its count of base units,
 *   "1,234 units"; hidden where the body names none. A record reads no
 *   asset's decimal places, so for an asset that has them, units and
 *   money show base units, not the amount a person means;
 * - asset: the asset an amount is in, by its ID; hidden where it is the
 *   currency, as the amount then says $fake6529;
 * - number and signed: a figure;
 * - timeMs and timeS: a UTC date and time; day: a UTC day number's date;
 * - text and handle: words as signed ("@handle" for a handle);
 * - document: whether a document is named;
 * - yesNo: 0 or 1 as No or Yes; bool the same;
 * - enum: a value's words, by `words`;
 * - ops: kinds of transaction, by their records' labels;
 * - count: how many items a list has.
 */
export type FieldShow =
  | "hidden"
  | "account"
  | "id"
  | "amount"
  | "money"
  | "asset"
  | "units"
  | "number"
  | "signed"
  | "timeMs"
  | "timeS"
  | "day"
  | "text"
  | "handle"
  | "document"
  | "yesNo"
  | "bool"
  | "enum"
  | "ops"
  | "count";

export interface FieldSpec {
  readonly show: FieldShow;
  /** For `enum`: each value's words; a value without words shows as a number. */
  readonly words?: Readonly<Record<string, MessageKey>>;
  /** A label of its own, where the field's global label says something else here. */
  readonly label?: MessageKey;
  /**
   * The value in words, where neither its show nor `words` says it (a use
   * case's name); null to fall back to the show. `body` is the whole body,
   * for a value another field gives meaning to (a member by its place).
   */
  readonly format?: (
    value: unknown,
    ctx: SayContext,
    body: BodyReader
  ) => RecordPart | null;
  /** Shown only where the body says so (a token ID only for one token). */
  readonly when?: (body: BodyReader) => boolean;
  /** For `money`: the field that names its asset; assetId or payAsset by default. */
  readonly asset?: string;
}

/** What a type's words read from the body, each value checked. */
export interface BodyReader {
  /** A 0x and 40 hex digits address, lowercase. */
  readonly address: (name: string) => Hex | null;
  /** A 32-byte word, lowercase. */
  readonly word: (name: string) => Hex | null;
  /** A word as an account: an address word as its address, else the word. */
  readonly account: (name: string) => Hex | null;
  readonly text: (name: string) => string | null;
  /** A whole number, signed or not, from a decimal string or a safe number. */
  readonly int: (name: string) => bigint | null;
  readonly list: (name: string) => readonly unknown[] | null;
  readonly raw: (name: string) => unknown;
}

export interface SayContext {
  readonly locale: SupportedLocale;
  /** The network's currency asset (GET /v1/ops), where known. */
  readonly currency?: Hex | null;
}

export interface OpWords {
  readonly group: RecordGroup;
  /** How fields show, beyond the defaults (records/fields.ts). */
  readonly fields?: Readonly<Record<string, FieldSpec>>;
  /**
   * Every variant `says` can give, so a test holds each phrase to the
   * message files in both forms.
   */
  readonly variants?: readonly string[];
  /** The sentence's variant from the body; null for the plain phrase. */
  readonly says?: (body: BodyReader, ctx: SayContext) => RecordSay | null;
  /**
   * The chain's refusals this type has words of its own for, by the
   * result's name: `transactions.records.{OP}.refused.{NAME}`. Others
   * use the shared words (records/index.ts), or none.
   */
  readonly refused?: readonly string[];
  /** Sent only by validators or the network, never from a person's screen. */
  readonly byValidators?: boolean;
  /**
   * Usually sent by validators' software, though any wallet may send it:
   * the record says so, and names its signer as for any other.
   */
  readonly usuallyValidators?: boolean;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ADDRESS = /^0x[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/;

const lowerText = (value: unknown): string | null =>
  typeof value === "string" ? value.toLowerCase() : null;

/** A word that holds an address (twelve zero bytes, then it) as the address. */
export function accountOfWord(word: string): Hex {
  return (ADDRESS_WORD.test(word) ? `0x${word.slice(26)}` : word) as Hex;
}

export const isZeroWord = (word: string): boolean => /^0x0{64}$/.test(word);

/** A reader over a body, as signed or as the chain's read gives it. */
export function bodyReader(body: unknown): BodyReader {
  const fields = isRecord(body) ? body : {};
  const raw = (name: string): unknown => fields[name];
  const address = (name: string): Hex | null => {
    const value = lowerText(raw(name));
    return value !== null && ADDRESS.test(value) ? (value as Hex) : null;
  };
  const word = (name: string): Hex | null => {
    const value = lowerText(raw(name));
    return value !== null && WORD.test(value) ? (value as Hex) : null;
  };
  return {
    raw,
    address,
    word,
    account: (name) => {
      const w = word(name);
      if (w !== null) {
        return isZeroWord(w) ? null : accountOfWord(w);
      }
      return address(name);
    },
    text: (name) => {
      const value = raw(name);
      return typeof value === "string" ? value : null;
    },
    int: (name) => {
      const value = raw(name);
      if (typeof value === "number" && Number.isSafeInteger(value)) {
        return BigInt(value);
      }
      return typeof value === "string" && /^-?\d{1,78}$/.test(value)
        ? BigInt(value)
        : null;
    },
    list: (name) => {
      const value = raw(name);
      return Array.isArray(value) ? value : null;
    },
  };
}
