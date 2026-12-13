import { formatUtcDate, formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { getSourceMessage } from "@/i18n/messageRegistry";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoSay, DoSayValue } from "@/lib/chain-transactions/do/entry";
import { exactAmount } from "@/lib/chain-transactions/do/units";
import type { Say } from "@/lib/chain-transactions/send";

/**
 * Words on a /transactions/do screen: an entry's own (its guard's, its
 * picks', its notes' and its check's), the screen's, and the help an entry
 * writes for its screen. Every value an entry says is written here, the
 * one place: an amount exactly, every place it has, and a date in UTC, so
 * a value reads alike on every screen.
 */

/** One value an entry says, as the screen writes it. */
export function sayValue(
  locale: SupportedLocale,
  value: DoSayValue
): string | number {
  if (typeof value === "string" || typeof value === "number") {
    return value;
  }
  if (value.kind === "amount") {
    return exactAmount(value.units, value.decimals);
  }
  return value.kind === "date"
    ? formatUtcDate(locale, value.ms)
    : formatUtcDateTime(locale, value.ms);
}

/** An entry's values, each written as the screen writes it. */
export const sayValues = (
  locale: SupportedLocale,
  values: DoSay["values"]
): Readonly<Record<string, string | number>> =>
  Object.fromEntries(
    Object.entries(values ?? {}).map(([name, value]) => [
      name,
      sayValue(locale, value),
    ])
  );

/** An entry's words, with their values. */
export const sayText = (locale: SupportedLocale, say: DoSay): string =>
  t(locale, say.words, sayValues(locale, say.values));

/** An entry's words as a line in a tone, its values written. */
export const sayLine = (
  locale: SupportedLocale,
  say: DoSay,
  tone: Say["tone"]
): Say => ({ tone, key: say.words, values: sayValues(locale, say.values) });

/**
 * The help an entry writes for its screen, under its row's id:
 * `transactions.do.{row}.lede`, or `.fields.{path}.help` for a field
 * (a nested field's path without its list marks: "grantees.id"). Null
 * where the entry writes none.
 */
export function helpText(
  locale: SupportedLocale,
  row: string,
  part: string
): string | null {
  const key = `transactions.do.${row}.${part}`;
  return getSourceMessage(key) === undefined
    ? null
    : t(locale, key as MessageKey);
}

/** A field's help key part, from its path. */
export const fieldHelpPart = (path: string): string =>
  `fields.${path.replace(/\[\]/g, "")}.help`;

/**
 * The words for a choice or a flag: the entry's help block's
 * `fields.{path}.choices.{value}` where it writes one, else the choice's
 * own words.
 */
export function choiceText(
  locale: SupportedLocale,
  row: string,
  path: string,
  choice: { readonly value: number; readonly words: MessageKey }
): string {
  return (
    helpText(
      locale,
      row,
      `fields.${path.replace(/\[\]/g, "")}.choices.${choice.value}`
    ) ?? t(locale, choice.words)
  );
}
