import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import type { RecordPart, RecordSay } from "./types";

/**
 * Small parts the record files share: a message key, a sentence and its
 * words, an end in words, and a whole number read from a body.
 */

export const key = (op: string, rest: string): MessageKey =>
  `transactions.records.${op}.${rest}` as MessageKey;

export const say = (
  variant: string,
  values: Readonly<Record<string, RecordPart>>
): RecordSay => ({ variant, values });

export const words = (
  k: MessageKey,
  values?: Readonly<Record<string, RecordPart>>
): RecordPart => (values === undefined ? { words: k } : { words: k, values });

/** "with no end date", or "until {time}". */
export const untilPart = (time: string | null): RecordPart =>
  time === null
    ? words("transactions.records.words.noEndDate")
    : words("transactions.records.words.until", { time });

export const decimalOf = (value: unknown): bigint | null => {
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return BigInt(value);
  }
  return typeof value === "string" && /^\d{1,20}$/.test(value)
    ? BigInt(value)
    : null;
};
