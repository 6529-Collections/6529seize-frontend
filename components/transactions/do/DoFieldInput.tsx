"use client";

import { useId } from "react";

import {
  CHAIN_HINT_CLASS,
  CHAIN_LABEL_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoSay } from "@/lib/chain-transactions/do/entry";
import type {
  AccountAnswer,
  Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";

import { TX_LINK } from "../txUi";

import {
  DoAccountInput,
  DoChoiceInput,
  DoDocumentInput,
  DoFieldNote,
  DoOpsInput,
  DoPickInput,
  DoTextInput,
  DoTickInput,
  type OpChoice,
  type PickItem,
} from "./DoInputs";
import { labelOf } from "./doFormParts";
import { fieldHelpPart, helpText } from "./doWords";

/** What every field of the form shares: the form's state as the fields read it. */
export interface FieldEnv {
  readonly locale: SupportedLocale;
  readonly busy: boolean;
  /** The row's id, which the entry's help is written under. */
  readonly rowId: string | null;
  /** Problems by a field's place ("grantees.0.id"). */
  readonly problems: ReadonlyMap<string, DoSay>;
  /** Places still waiting for a lookup. */
  readonly waiting: ReadonlySet<string>;
  /** The items a pick field offers, by its place. */
  readonly picks: (at: string) => readonly PickItem[];
  /** The operations the chain runs, for a field of kinds of transaction. */
  readonly ops: readonly OpChoice[];
  /** What a handle, ID or address typed is, as the form has looked it up. */
  readonly lookup: (text: string) => AccountAnswer | undefined;
  /** A pick at the top of the body, and what it sets. */
  readonly onPick: (field: FormField, item: PickItem) => void;
}

/** The words for a field kind's shape, where its entry writes no help. */
const HINTS: Readonly<Record<string, MessageKey>> = {
  wallet: "transactions.doScreen.hint.wallet",
  identity: "transactions.doScreen.hint.identity",
  account: "transactions.doScreen.hint.account",
  day: "transactions.doScreen.hint.day",
  timeS: "transactions.doScreen.hint.time",
  timeMs: "transactions.doScreen.hint.time",
  handle: "transactions.doScreen.hint.handle",
};

const recordOf = (typed: Typed): Readonly<Record<string, Typed>> =>
  typeof typed === "object" && typed !== null && !Array.isArray(typed)
    ? (typed as Readonly<Record<string, Typed>>)
    : {};

/** The input for a leaf field, by its kind. */
function LeafInput({
  field,
  at,
  id,
  describedBy,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField;
  readonly at: string;
  readonly id: string;
  readonly describedBy: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const { locale, busy } = env;
  const base = { locale, id, busy, describedBy, typed, onChange };
  const { how } = field;
  switch (how.kind) {
    case "identity":
    case "account":
      return (
        <DoAccountInput
          {...base}
          kind={how.kind}
          answer={typeof typed === "string" ? env.lookup(typed) : undefined}
        />
      );
    case "yesNo":
      return <DoTickInput {...base} label={field.label} />;
    case "choice":
      return <DoChoiceInput {...base} choices={how.choices} />;
    case "pick":
      return (
        <DoPickInput
          {...base}
          items={env.picks(at)}
          onPick={(item) => env.onPick(field, item)}
        />
      );
    case "ops":
      return (
        <DoOpsInput
          {...base}
          many={field.type.kind === "list" || field.type.kind === "set"}
          ops={env.ops}
        />
      );
    case "document":
      return <DoDocumentInput {...base} />;
    case "wallet":
    case "amount":
    case "number":
    case "day":
    case "timeS":
    case "timeMs":
    case "text":
    case "handle":
      return (
        <DoTextInput
          id={id}
          busy={busy}
          describedBy={describedBy}
          kind={how.kind}
          typed={typed}
          onChange={onChange}
        />
      );
    // Shown field by field (DoFieldInput), or set by the screen.
    case "struct":
    case "list":
    case "fixed":
      return null;
  }
}

/** A list's rows, each filled as its item says, with Add and Remove. */
function ListRows({
  field,
  at,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField & { readonly item: FormField };
  readonly at: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const rows: readonly Typed[] = Array.isArray(typed) ? typed : [];
  const full = field.maxItems !== undefined && rows.length >= field.maxItems;
  return (
    <div className="tw-flex tw-flex-col tw-gap-3">
      {rows.map((row, i) => (
        <div
          // Rows have no id of their own; their place is what they are.
          key={`${at}.${i}`}
          className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3"
        >
          <DoFieldInput
            field={field.item}
            at={`${at}.${i}`}
            typed={row}
            onChange={(next) =>
              onChange(rows.map((r, j) => (j === i ? next : r)))
            }
            env={env}
          />
          <button
            type="button"
            className={`${TX_LINK} tw-self-start tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
            disabled={env.busy}
            onClick={() => onChange(rows.filter((_r, j) => j !== i))}
          >
            {t(env.locale, "transactions.doScreen.list.remove", {
              number: i + 1,
            })}
          </button>
        </div>
      ))}
      {!full && (
        <button
          type="button"
          className={`${TX_LINK} tw-self-start tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
          disabled={env.busy}
          onClick={() => onChange([...rows, null])}
        >
          {t(env.locale, "transactions.doScreen.list.add")}
        </button>
      )}
      {full && (
        <p className={CHAIN_HINT_CLASS}>
          {t(env.locale, "transactions.doScreen.list.full", {
            max: field.maxItems,
          })}
        </p>
      )}
    </div>
  );
}

/**
 * One field of the form: its label (the record's word), the input its
 * kind takes, the entry's help for it (or the shape it is typed in), and
 * its problem in words. A struct's fields and a list's rows are fields of
 * their own. A field the screen sets itself shows nothing.
 */
export function DoFieldInput({
  field,
  at,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField;
  readonly at: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const id = useId();
  const { locale } = env;
  if (field.how.kind === "fixed") {
    return null;
  }
  const label = labelOf(locale, field.label);
  const help = helpText(locale, env.rowId, fieldHelpPart(field.path));
  const hint = HINTS[field.how.kind];
  const below = `${id}-below`;
  if (field.fields !== undefined) {
    const own = recordOf(typed);
    return (
      <fieldset className="tw-m-0 tw-flex tw-flex-col tw-gap-4 tw-border-0 tw-p-0">
        <legend className={CHAIN_LABEL_CLASS}>{label}</legend>
        {help !== null && <p className={CHAIN_HINT_CLASS}>{help}</p>}
        {field.fields.map((inner) => (
          <DoFieldInput
            key={inner.name}
            field={inner}
            at={`${at}.${inner.name}`}
            typed={own[inner.name] ?? null}
            onChange={(next) => onChange({ ...own, [inner.name]: next })}
            env={env}
          />
        ))}
      </fieldset>
    );
  }
  const item = field.item;
  const tick = field.how.kind === "yesNo";
  return (
    <div data-field={field.path}>
      {!tick && (
        <label htmlFor={id} className={CHAIN_LABEL_CLASS}>
          {label}
          {field.optional && (
            <span className="tw-ml-2 tw-font-normal tw-text-iron-400">
              {t(locale, "transactions.doScreen.optional")}
            </span>
          )}
        </label>
      )}
      {item === undefined ? (
        <LeafInput
          field={field}
          at={at}
          id={id}
          describedBy={below}
          typed={typed}
          onChange={onChange}
          env={env}
        />
      ) : (
        <ListRows
          field={{ ...field, item }}
          at={at}
          typed={typed}
          onChange={onChange}
          env={env}
        />
      )}
      <div id={below}>
        {help !== null && <p className={CHAIN_HINT_CLASS}>{help}</p>}
        {help === null && hint !== undefined && (
          <p className={CHAIN_HINT_CLASS}>{t(locale, hint)}</p>
        )}
        <DoFieldNote
          locale={locale}
          problem={env.problems.get(at) ?? null}
          waiting={env.waiting.has(at)}
        />
      </div>
    </div>
  );
}
