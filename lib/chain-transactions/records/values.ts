import type { Hex } from "viem";

import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import { opNameOf, type OpSchema } from "../opSchema";

import {
  amountText,
  dayText,
  figureText,
  isDay,
  isMs,
  msText,
  secondsText,
} from "./format";
import { recordKey, wordsFor } from ".";
import {
  accountOfWord,
  isZeroWord,
  type BodyReader,
  type FieldShow,
  type FieldSpec,
  type RecordPart,
} from "./types";

/**
 * A body field's value in a record's details, as its show says: an
 * account, a figure, a date, words. Null leaves the row out: a value of
 * the wrong shape shows nothing rather than something wrong.
 */

/** A detail's value: words and accounts, or an ID shown short. */
export type DetailValue =
  | { readonly kind: "part"; readonly part: RecordPart }
  | { readonly kind: "id"; readonly id: string };

interface ValueContext {
  readonly locale: SupportedLocale;
  readonly schemas: readonly OpSchema[];
  readonly spec: FieldSpec;
  /** The whole body, for a value whose meaning another field gives. */
  readonly body: BodyReader;
  /** The network's currency asset, where known. */
  readonly currency: Hex | null;
}

/** The fields that may name an amount's asset, in the order tried. */
const ASSET_FIELDS = ["assetId", "payAsset"];

/**
 * Whether an amount is in the currency: true, false for another asset,
 * null where the body names no asset or the currency isn't known.
 */
function inCurrency(ctx: ValueContext): boolean | null {
  const names = ctx.spec.asset === undefined ? ASSET_FIELDS : [ctx.spec.asset];
  const asset = names.map((n) => ctx.body.word(n)).find((w) => w !== null);
  if (asset === undefined || ctx.currency === null) {
    return null;
  }
  return asset === ctx.currency.toLowerCase();
}

/** An amount in the asset its body names: $fake6529, or units of another. */
function moneyValue(value: unknown, ctx: ValueContext): DetailValue | null {
  const n = intOf(value);
  const currency = n === null ? null : inCurrency(ctx);
  if (n === null || currency === null) {
    return null;
  }
  return part(
    currency
      ? t(ctx.locale, "transactions.amount", {
          amount: amountText(ctx.locale, n),
        })
      : t(ctx.locale, "transactions.records.words.units", {
          count: figureText(ctx.locale, n),
        })
  );
}

/** The asset an amount is in: left out for the currency, else its ID. */
function assetValue(value: unknown, ctx: ValueContext): DetailValue | null {
  if (
    typeof value === "string" &&
    ctx.currency !== null &&
    value.toLowerCase() === ctx.currency.toLowerCase()
  ) {
    return null;
  }
  return idValue(value);
}

const NONE: RecordPart = { words: "transactions.records.words.none" };
const YES: RecordPart = { words: "transactions.records.words.yes" };
const NO: RecordPart = { words: "transactions.records.words.no" };

/** A whole number from a decimal string, a 0x number or a safe number. */
export function intOf(value: unknown): bigint | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  if (typeof value !== "string") {
    return null;
  }
  return /^-?\d{1,78}$/.test(value) || /^0x[0-9a-fA-F]{1,64}$/.test(value)
    ? BigInt(value)
    : null;
}

/** An address, or a word (an address word as its address); zero is none. */
function accountPart(value: unknown): RecordPart | null {
  if (typeof value !== "string") {
    return null;
  }
  const lower = value.toLowerCase();
  if (/^0x[0-9a-f]{40}$/.test(lower)) {
    return /^0x0{40}$/.test(lower) ? NONE : { account: lower as Hex };
  }
  if (!/^0x[0-9a-f]{64}$/.test(lower)) {
    return null;
  }
  return isZeroWord(lower) ? NONE : { account: accountOfWord(lower) };
}

const opLabel = (
  code: bigint,
  schemas: readonly OpSchema[],
  locale: SupportedLocale
): string => {
  const name = opNameOf(Number(code), schemas);
  return name !== null && wordsFor(name) !== null
    ? t(locale, recordKey(name, "label"))
    : `0x${code.toString(16).padStart(4, "0")}`;
};

/** Kinds of transaction, by their records' labels: "Rating and Handle". */
function opsPart(
  value: unknown,
  schemas: readonly OpSchema[],
  locale: SupportedLocale
): RecordPart | null {
  const out: string[] = [];
  for (const item of Array.isArray(value) ? value : [value]) {
    const code = intOf(item);
    if (code === null) {
      return null;
    }
    const label = opLabel(code, schemas, locale);
    if (!out.includes(label)) {
      out.push(label);
    }
  }
  return out.length === 0
    ? null
    : new Intl.ListFormat(locale, { type: "conjunction" }).format(out);
}

const yesNo = (yes: boolean): RecordPart => (yes ? YES : NO);

const part = (p: RecordPart | null): DetailValue | null =>
  p === null ? null : { kind: "part", part: p };

/** A figure through `words`; null where the value isn't one. */
const figure =
  (words: (n: bigint, locale: SupportedLocale) => RecordPart) =>
  (value: unknown, { locale }: ValueContext): DetailValue | null => {
    const n = intOf(value);
    return n === null ? null : part(words(n, locale));
  };

/** Text as signed, `shape`d; empty text is none. */
const text =
  (shape: (s: string) => string) =>
  (value: unknown): DetailValue | null => {
    if (typeof value !== "string") {
      return null;
    }
    return part(value === "" ? NONE : shape(value));
  };

function idValue(value: unknown): DetailValue | null {
  if (typeof value !== "string" || !/^0x[0-9a-fA-F]+$/.test(value)) {
    return null;
  }
  return /^0x0+$/.test(value)
    ? part(NONE)
    : { kind: "id", id: value.toLowerCase() };
}

function documentValue(value: unknown): DetailValue | null {
  if (value === null || value === "0x" || value === "") {
    return part(NONE);
  }
  return typeof value === "string"
    ? part({ words: "transactions.records.words.document" })
    : null;
}

function enumValue(value: unknown, ctx: ValueContext): DetailValue | null {
  const n = intOf(value);
  const words = n === null ? undefined : ctx.spec.words?.[n.toString()];
  if (words !== undefined) {
    return part({ words });
  }
  return n === null ? null : part(figureText(ctx.locale, n));
}

const SHOWS: Readonly<
  Record<FieldShow, (value: unknown, ctx: ValueContext) => DetailValue | null>
> = {
  hidden: () => null,
  account: (value) => part(accountPart(value)),
  id: idValue,
  amount: figure((n, locale) =>
    t(locale, "transactions.amount", { amount: amountText(locale, n) })
  ),
  money: moneyValue,
  asset: assetValue,
  units: figure((n, locale) =>
    t(locale, "transactions.records.words.units", {
      count: figureText(locale, n),
    })
  ),
  number: figure((n, locale) => figureText(locale, n)),
  signed: figure((n, locale) => `${n > 0n ? "+" : ""}${figureText(locale, n)}`),
  timeMs: figure((n, locale) => (isMs(n) ? msText(locale, n) : NONE)),
  timeS: figure((n, locale) => (n > 0n ? secondsText(locale, n) : NONE)),
  day: figure((n, locale) => (isDay(n) ? dayText(locale, n) : NONE)),
  text: text((s) => s),
  handle: text((s) => `@${s}`),
  document: documentValue,
  yesNo: figure((n) => yesNo(n !== 0n)),
  bool: (value) => (typeof value === "boolean" ? part(yesNo(value)) : null),
  enum: enumValue,
  ops: (value, ctx) => part(opsPart(value, ctx.schemas, ctx.locale)),
  count: (value, ctx) =>
    Array.isArray(value)
      ? part(figureText(ctx.locale, BigInt(value.length)))
      : null,
};

/** One value as its field's spec says; null to leave the row out. */
export function detailValue(input: {
  readonly spec: FieldSpec;
  readonly value: unknown;
  readonly locale: SupportedLocale;
  readonly schemas: readonly OpSchema[];
  readonly body: BodyReader;
  readonly currency: Hex | null;
}): DetailValue | null {
  const { spec, value, locale, currency } = input;
  const own = spec.format?.(value, { locale, currency }, input.body) ?? null;
  if (own !== null) {
    return { kind: "part", part: own };
  }
  return SHOWS[spec.show](value, { ...input, spec });
}
