import type { SupportedLocale } from "@/i18n/locales";
import { getSourceMessage } from "@/i18n/messageRegistry";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { AskResult } from "@/lib/chain-transactions/do/doAsk";
import type {
  BodyReading,
  Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import type { Form, FormField } from "@/lib/chain-transactions/do/form";
import type { OpsFacts } from "@/lib/chain-transactions/reads";
import { recordKey } from "@/lib/chain-transactions/records";
import type { Say } from "@/lib/chain-transactions/send";

import type { OpChoice } from "./DoInputs";
import { sayLine } from "./doWords";

/** What the form works out apart from its screen. */

/** A place in the body ("grantees.0.who") as its field's path ("grantees[].who"). */
export const pathOf = (at: string): string =>
  at.replace(/\.(\d+)(?=\.|$)/g, "[]");

/** The form field at `path`, a struct's or a list item's included. */
function fieldAt(fields: readonly FormField[], path: string): FormField | null {
  for (const field of fields) {
    if (field.path === path) {
      return field;
    }
    const inner = fieldAt(
      [
        ...(field.fields ?? []),
        ...(field.item === undefined ? [] : [field.item]),
      ],
      path
    );
    if (inner !== null) {
      return inner;
    }
  }
  return null;
}

/**
 * Every handle, ID or address typed in an identity or account field, a
 * struct's and a list row's included, for the form to look up.
 */
export function accountTexts(
  fields: readonly FormField[],
  typed: Readonly<Record<string, Typed>>
): string[] {
  return fields.flatMap((field) => textsIn(field, typed[field.name] ?? null));
}

function textsIn(field: FormField, typed: Typed): string[] {
  const { fields, item } = field;
  if (fields !== undefined) {
    const own =
      typeof typed === "object" && typed !== null && !Array.isArray(typed)
        ? (typed as Readonly<Record<string, Typed>>)
        : {};
    return accountTexts(fields, own);
  }
  if (item !== undefined) {
    const rows: readonly Typed[] = Array.isArray(typed)
      ? (typed as readonly Typed[])
      : [];
    return rows.flatMap((row) => textsIn(item, row));
  }
  const looked = field.how.kind === "identity" || field.how.kind === "account";
  return looked && typeof typed === "string" && typed.trim() !== ""
    ? [typed.trim()]
    : [];
}

/** A field's label in words: its record's, else a plain stand-in. */
export function labelOf(locale: SupportedLocale, key: MessageKey): string {
  return getSourceMessage(key) === undefined
    ? t(locale, "transactions.doScreen.field")
    : t(locale, key);
}

/**
 * The kinds of transaction the chain runs, for a field that names some:
 * each by its record's name, in the order of those names.
 */
export function opChoices(
  locale: SupportedLocale,
  facts: OpsFacts
): OpChoice[] {
  return facts.schemas
    .map((schema) => {
      const key = recordKey(schema.name, "label");
      return {
        code: `0x${schema.opType.toString(16).padStart(4, "0")}`,
        label:
          getSourceMessage(key) === undefined ? schema.name : t(locale, key),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

/**
 * Why Continue can't be pressed yet, in one line; null when it can, or
 * when the reason shows elsewhere (a field's problem, the guard, the
 * wallet to connect, the fee's own line).
 */
export function whyNot(input: {
  readonly locale: SupportedLocale;
  readonly form: Form;
  readonly reading: BodyReading;
  readonly own: AskResult | null;
}): Say | null {
  const { locale, form, reading, own } = input;
  if (own !== null && "refused" in own) {
    return sayLine(locale, own.refused, "bad");
  }
  if (reading.problems.size > 0) {
    return null;
  }
  if (reading.waiting.length > 0) {
    return { tone: "dim", key: "transactions.send.to.checking" };
  }
  const [first] = reading.empty;
  if (first !== undefined) {
    const field = fieldAt(form.fields, pathOf(first));
    return {
      tone: "dim",
      key: "transactions.doScreen.fillIn",
      values: {
        field:
          field === null
            ? t(locale, "transactions.doScreen.field")
            : labelOf(locale, field.label),
      },
    };
  }
  return null;
}
