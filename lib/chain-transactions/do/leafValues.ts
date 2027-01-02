import type { Hex } from "viem";

import { displayHandle, isOrdinaryHandle } from "@/helpers/chainHandle";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { CeType } from "@/lib/chain/codec/schema";
import { addressWord } from "@/lib/chain-identity/state";
import { docCid } from "@/lib/chain-waves/docs";

import { checksumOk, groupsOk, handleOf } from "../send";
import { whole } from "../typedValues";

import { isPlaces, type DoBody } from "./entry";
import type {
  DocKept,
  DocTyped,
  Parsed,
  Typed,
  ValueContext,
} from "./fieldValues";
import type { FormField } from "./form";
import { CURRENCY_DECIMALS, exactAmount, unitsOf } from "./units";

/**
 * Reading one typed value as its field's kind (fieldValues.ts leafOf): a
 * number, a date, a wallet, an identity, an amount, text, kinds of
 * transaction or a document, each as its codec type takes it, or a
 * problem in plain words.
 */

export const EMPTY: Parsed = { empty: true };
const WAITING: Parsed = { waiting: true };

/** The screen's own words for a field's problem. */
export const P = "transactions.doScreen.problem";

export const say = (
  words: string,
  values?: Readonly<Record<string, string | number>>
): Parsed => ({
  problem: {
    words: words as MessageKey,
    ...(values === undefined ? {} : { values }),
  },
});

export const isDocTyped = (typed: Typed): typed is DocTyped =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "bytes" in typed;

export const isDocKept = (typed: Typed): typed is DocKept =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "kept" in typed;

export const textOf = (typed: Typed): string =>
  typeof typed === "string" ? typed.trim() : "";

/** A typed field's reading: empty when nothing is typed. */
export const withText = (
  typed: Typed,
  read: (text: string) => Parsed
): Parsed => {
  const text = textOf(typed);
  return text === "" ? EMPTY : read(text);
};

/** An integer as the body takes it for `type`. */
export const intValue = (type: CeType, n: bigint): number | string =>
  (type.kind === "uint" || type.kind === "int") && type.bits <= 32
    ? Number(n)
    : n.toString();

/** The range an integer type holds. */
function intRange(type: CeType): {
  readonly min: bigint;
  readonly max: bigint;
} {
  if (type.kind === "int") {
    const half = 1n << BigInt(type.bits - 1);
    return { min: -half, max: half - 1n };
  }
  const bits = type.kind === "uint" ? type.bits : 256;
  return { min: 0n, max: (1n << BigInt(bits)) - 1n };
}

/**
 * A whole number, within the type's range and the field's. Commas may
 * group its digits in threes, as Send takes them (send.ts `groupsOk`);
 * a comma anywhere else is refused, never dropped, so "1,5" isn't read
 * as 15. `show` writes a limit as the person reads it (an amount in its
 * own units, not its base units).
 */
export function wholeNumber(
  text: string,
  type: CeType,
  limits: { readonly min?: bigint; readonly max?: bigint },
  show: (n: bigint) => string = (n) => n.toString()
): Parsed {
  const digits = text.startsWith("-") ? text.slice(1) : text;
  if (digits.includes(",") && !groupsOk(digits)) {
    return say(`${P}.whole`);
  }
  const plain = text.replaceAll(",", "");
  if (!/^-?\d{1,78}$/.test(plain)) {
    return say(`${P}.whole`);
  }
  const n = BigInt(plain);
  const range = intRange(type);
  const min =
    limits.min !== undefined && limits.min > range.min ? limits.min : range.min;
  const max =
    limits.max !== undefined && limits.max < range.max ? limits.max : range.max;
  if (n < min) {
    return say(`${P}.atLeast`, { min: show(min) });
  }
  if (n > max) {
    return say(`${P}.atMost`, { max: show(max) });
  }
  return { value: intValue(type, n) };
}

const DAY_MS = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;
const TIME_S = /^(\d{2}):(\d{2}):(\d{2})$/;

/** A date typed as YYYY-MM-DD, or with a time, read as UTC; null if not one. */
function utcMs(text: string, withTime: boolean): number | null {
  const [day = "", time, extra] = text.split("T");
  const date = DATE.exec(day);
  if (
    date === null ||
    extra !== undefined ||
    withTime !== (time !== undefined)
  ) {
    return null;
  }
  const clock =
    time === undefined
      ? ["", "0", "0", "0"]
      : (TIME.exec(time) ?? TIME_S.exec(time));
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
  return back.getUTCDate() === Number(d) &&
    back.getUTCMonth() === Number(mo) - 1
    ? ms
    : null;
}

export function dateValue(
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
  return n < min || n > max
    ? say(`${P}.dateRange`)
    : { value: intValue(type, n) };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const ID = /^0x[0-9a-fA-F]{64}$/;
const ZERO_ADDRESS = /^0x0{40}$/;

/** A wallet's address as the body takes it: itself, or its 32-byte word. */
const walletValue = (address: string, type: CeType): Hex => {
  const lower = address.toLowerCase() as Hex;
  return type.kind === "address" ? lower : addressWord(lower);
};

export function walletOf(text: string, type: CeType): Parsed {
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
export function identityOf(text: string, ctx: ValueContext): Parsed {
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
    ? say("transactions.send.to.noHandle", {
        handle: `@${displayHandle(handle)}`,
      })
    : { value: found.principalId.toLowerCase() };
}

type AccountHow = Extract<FormField["how"], { kind: "account" }>;

/**
 * An identity or a wallet, as the person chooses: a handle, an ID or an
 * address. Where the body writes the account's kind beside it (`kinds`),
 * only a kind given a code may be typed, and its code goes beside it.
 */
export function accountOf(
  text: string,
  type: CeType,
  how: AccountHow,
  ctx: ValueContext
): Parsed {
  const { kinds } = how;
  const wallet = ADDRESS.test(text);
  if (!wallet && !ID.test(text) && handleOf(text) === null) {
    return say(`${P}.account`);
  }
  if (kinds !== undefined) {
    const code = wallet ? kinds.wallet : kinds.identity;
    if (code === undefined) {
      return say(wallet ? `${P}.identityOnly` : `${P}.walletOnly`);
    }
    const read = wallet ? walletOf(text, type) : identityOf(text, ctx);
    return "value" in read
      ? { value: read.value, beside: { field: kinds.field, value: code } }
      : read;
  }
  return wallet ? walletOf(text, type) : identityOf(text, ctx);
}

type AmountHow = Extract<FormField["how"], { kind: "amount" }>;

/** An amount field: its type, how it is filled, and whether its record built it. */
type AmountField = Pick<FormField, "type" | "recordMoney"> & {
  readonly how: AmountHow;
};

/** Whether an amount is of $fake6529, and its decimal places. */
interface AmountScale {
  readonly currency: boolean;
  readonly places: number;
}

/**
 * An amount's scale (entry.ts `DoPlaces`). With an asset, the amount is
 * $fake6529 where that asset is the network's currency, and then has its
 * 18 places whatever the entry gives. Without one, it is $fake6529 unless
 * the entry gives places (a token's cap, in the token's own). The entry's
 * places are its number, or the whole number in the body field it names,
 * 0 to 18 (`isPlaces`). Null until the asset is in the body and that
 * field holds such a number, and for an asset whose places the entry left
 * out, so no amount is read at places its asset doesn't have.
 */
export function amountScale(
  how: AmountHow,
  body: DoBody,
  currency: string | null
): AmountScale | null {
  let isCurrency = how.decimals === undefined;
  if (how.asset !== undefined) {
    const asset = body[how.asset];
    if (typeof asset !== "string") {
      return null;
    }
    isCurrency =
      currency !== null && asset.toLowerCase() === currency.toLowerCase();
  }
  // $fake6529 keeps its 18 places, whatever the entry gives.
  if (isCurrency) {
    return { currency: true, places: CURRENCY_DECIMALS };
  }
  const given = how.decimals;
  if (given === undefined) {
    return null;
  }
  const read = "places" in given ? given.places : whole(body[given.field]);
  const places = typeof read === "bigint" ? Number(read) : read;
  return isPlaces(places) ? { currency: false, places } : null;
}

/**
 * An amount in base units, at its scale (amountScale): $fake6529's 18
 * places, or the places the entry gives its asset; its limits written in
 * its own units. A money field its record built (form.ts `recordMoney`)
 * takes only $fake6529: the screen can't fill in another asset's amount
 * there, since no one has read that asset's places.
 */
export function amountOf(
  text: string,
  field: AmountField,
  body: DoBody,
  ctx: ValueContext
): Parsed {
  const { type, how } = field;
  const scale = amountScale(how, body, ctx.currency);
  if (scale === null) {
    return WAITING;
  }
  if (field.recordMoney === true && !scale.currency) {
    return say("transactions.doScreen.cantFill");
  }
  const { currency, places: decimals } = scale;
  const limits = {
    ...(how.min === undefined ? {} : { min: how.min }),
    ...(how.max === undefined ? {} : { max: how.max }),
  };
  const read = unitsOf(text, decimals);
  if ("problem" in read) {
    return say(read.problem, read.values);
  }
  const unit = currency ? " $fake6529" : "";
  return wholeNumber(
    read.units.toString(),
    type,
    currency ? limits : { min: 1n, ...limits },
    (n) => `${exactAmount(n, decimals)}${unit}`
  );
}

const utf8Length = (text: string): number =>
  new TextEncoder().encode(text).length;

export function textValue(
  kind: "text" | "handle",
  text: string,
  type: CeType
): Parsed {
  if (kind === "handle") {
    const handle = text.trim().replace(/^@/, "").toLowerCase();
    return isOrdinaryHandle(handle) ? { value: handle } : say(`${P}.handle`);
  }
  const max = type.kind === "string" ? type.max : Infinity;
  return utf8Length(text) > max
    ? say(`${P}.tooLong`, { max })
    : { value: text };
}

/** Kinds of transaction, by code ("0x0901"); a set's sorted, without repeats. */
export function opsOf(typed: Typed, type: CeType): Parsed {
  const many = type.kind === "list" || type.kind === "set";
  const texts = Array.isArray(typed)
    ? (typed as readonly Typed[]).map(textOf)
    : [textOf(typed)];
  const codes = [
    ...new Set(texts.filter((t) => /^0x[0-9a-f]{4}$/i.test(t)).map(Number)),
  ].sort((a, b) => a - b);
  if (codes.length === 0) {
    return EMPTY;
  }
  if (many) {
    return { value: codes };
  }
  return codes.length === 1 ? { value: codes[0] } : say(`${P}.pickOne`);
}

/**
 * A document: one already kept, or a file or text given now; none is
 * empty bytes where the field may be left empty.
 */
export function documentOf(typed: Typed, empty: boolean): Parsed {
  if (isDocKept(typed)) {
    return { value: typed.kept };
  }
  if (isDocTyped(typed) && typed.bytes.length > 0) {
    return { value: docCid(typed.bytes), doc: typed.bytes };
  }
  return empty ? { value: "0x" } : EMPTY;
}
