import type { SupportedLocale } from "@/i18n/locales";
import { getSourceMessage } from "@/i18n/messageRegistry";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoSay } from "@/lib/chain-transactions/do/entry";
import type { Say } from "@/lib/chain-transactions/send";

/**
 * Words on a /transactions/do screen: an entry's own (its guard's, its
 * picks' and its signers'), the screen's, and the help an entry writes for
 * its screen. Every value an entry says goes through `sayText`, so a typed
 * value (an amount, a date) is written one way on every screen.
 */

/** An entry's words, with their values. */
export const sayText = (locale: SupportedLocale, say: DoSay): string =>
  t(locale, say.words, say.values ?? {});

/** An entry's words as a line under a field, in its tone. */
export const sayLine = (say: DoSay, tone: Say["tone"]): Say => ({
  tone,
  key: say.words,
  ...(say.values === undefined ? {} : { values: say.values }),
});

/**
 * The help an entry writes for its screen, under its row's id:
 * `transactions.do.{rowId}.lede`, or `.fields.{path}.help` for a field
 * (a nested field's path without its list marks: "grantees.id"). Null
 * where the entry writes none.
 */
export function helpText(
  locale: SupportedLocale,
  rowId: string | null,
  part: string
): string | null {
  if (rowId === null) {
    return null;
  }
  const key = `transactions.do.${rowId}.${part}`;
  return getSourceMessage(key) === undefined
    ? null
    : t(locale, key as MessageKey);
}

/** A field's help key part, from its path. */
export const fieldHelpPart = (path: string): string =>
  `fields.${path.replace(/\[\]/g, "")}.help`;
