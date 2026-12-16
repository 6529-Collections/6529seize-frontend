"use client";

import { useId } from "react";

import {
  CHAIN_HINT_CLASS,
  CHAIN_LABEL_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoPickItem, DoSay } from "@/lib/chain-transactions/do/entry";
import type {
  AccountAnswer,
  Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import type { FormField } from "@/lib/chain-transactions/do/form";
import { flagsWidth } from "@/lib/chain-transactions/do/pickRules";

import { SayLine, TX_LINK } from "../txUi";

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
} from "./DoInputs";
import { DoFileInput, DoFlagsInput } from "./DoKindInputs";
import { labelOf } from "./doFormParts";
import { fieldHelpPart, helpText, sayLine } from "./doWords";

/** What every field of the form shares: the form's state as the fields read it. */
export interface FieldEnv {
  readonly locale: SupportedLocale;
  readonly busy: boolean;
  /** The entry's slug, which the console names its mistakes by. */
  readonly slug: string;
  /** The row's id, which the entry's help is written under. */
  readonly rowId: string;
  /** Problems by a field's place ("grantees.0.id"). */
  readonly problems: ReadonlyMap<string, DoSay>;
  /** Places still waiting for a lookup. */
  readonly waiting: ReadonlySet<string>;
  /** Places the body says aren't typed, which show nothing. */
  readonly hidden: ReadonlySet<string>;
  /** The items a pick field offers, by its place. */
  readonly picks: (at: string) => readonly DoPickItem[];
  /** A pick's lines about its items as a whole, by its place. */
  readonly pickNotes: (at: string) => readonly DoSay[];
  /** The operations the chain runs, for a field of kinds of transaction. */
  readonly ops: readonly OpChoice[];
  /** What a handle, ID or address typed is, as the form has looked it up. */
  readonly lookup: (text: string) => AccountAnswer | undefined;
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
  word: "transactions.doScreen.hint.word",
};

/**
 * Kinds whose shape words show beside the entry's help too: a date is read
 * in UTC whatever that help says.
 */
const HINT_WITH_HELP: ReadonlySet<string> = new Set(["day", "timeS", "timeMs"]);

const recordOf = (typed: Typed): Readonly<Record<string, Typed>> =>
  typeof typed === "object" && typed !== null && !Array.isArray(typed)
    ? (typed as Readonly<Record<string, Typed>>)
    : {};

/**
 * Which accounts a field takes: an identity or a wallet, or, where the
 * body writes the account's kind beside it, only the kinds given a code.
 */
function accountKind(field: FormField): "identity" | "wallet" | "account" {
  const { how } = field;
  if (how.kind === "identity") {
    return "identity";
  }
  if (how.kind !== "account" || how.kinds === undefined) {
    return "account";
  }
  const { identity, wallet } = how.kinds;
  if (identity === undefined) {
    return "wallet";
  }
  return wallet === undefined ? "identity" : "account";
}

/**
 * The words for a field's shape: its kind's, or for an amount of
 * $fake6529 (no asset, no places of its own) the unit and its places.
 */
function hintOf(field: FormField): MessageKey | undefined {
  const { how } = field;
  if (how.kind === "amount") {
    return how.asset === undefined && how.decimals === undefined
      ? "transactions.doScreen.hint.amount"
      : undefined;
  }
  return HINTS[how.kind === "account" ? accountKind(field) : how.kind];
}

/**
 * The id of the label of the field whose input is `id`, which names the
 * input's group where it is one (flags, a pick's or a file's items, kinds
 * of transaction ticked, a list's rows).
 */
const labelIdOf = (id: string): string => `${id}-label`;

/** The input for a leaf field, by its kind. */
function LeafInput({
  field,
  at,
  top,
  id,
  describedBy,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField;
  readonly at: string;
  readonly top: boolean;
  readonly id: string;
  readonly describedBy: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const { locale, busy } = env;
  const base = {
    locale,
    id,
    busy,
    describedBy,
    typed,
    onChange,
    required: !field.optional,
  };
  const { how } = field;
  switch (how.kind) {
    case "identity":
    case "account":
      return (
        <DoAccountInput
          {...base}
          kind={accountKind(field)}
          answer={typeof typed === "string" ? env.lookup(typed) : undefined}
        />
      );
    case "yesNo":
      return <DoTickInput {...base} label={labelOf(locale, field.label)} />;
    case "choice":
      return <DoChoiceInput {...base} choices={how.choices} />;
    case "flags":
      return (
        <DoFlagsInput
          {...base}
          how={how}
          width={flagsWidth(field.type)}
          labelledBy={labelIdOf(id)}
          row={env.rowId}
          path={field.path}
        />
      );
    case "file":
      return (
        <DoFileInput
          {...base}
          how={how}
          labelledBy={labelIdOf(id)}
          slug={env.slug}
          path={field.path}
          top={top}
        />
      );
    case "pick":
      return (
        <div className="tw-flex tw-flex-col tw-gap-2">
          {env.pickNotes(at).map((note, index) => (
            <SayLine
              key={`${note.words}-${index}`}
              locale={locale}
              say={sayLine(locale, note, "dim")}
            />
          ))}
          <DoPickInput
            {...base}
            labelledBy={labelIdOf(id)}
            items={env.picks(at)}
            {...(how.many === undefined ? {} : { many: how.many })}
          />
        </div>
      );
    case "ops":
      return (
        <DoOpsInput
          {...base}
          labelledBy={labelIdOf(id)}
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
    case "word":
      return (
        <DoTextInput
          required={!field.optional}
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

/**
 * A list's rows, each filled as its item says, with Add and Remove: one
 * group, named by the field's label (`labelledBy`).
 */
function ListRows({
  field,
  at,
  labelledBy,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField & { readonly item: FormField };
  readonly at: string;
  readonly labelledBy: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const rows: readonly Typed[] = Array.isArray(typed) ? typed : [];
  const full = field.maxItems !== undefined && rows.length >= field.maxItems;
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      className="tw-flex tw-flex-col tw-gap-3"
    >
      {rows.map((row, i) => (
        <div
          // Rows have no id of their own; their place is what they are.
          key={`${at}.${i}`}
          className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3"
        >
          <DoFieldInput
            field={field.item}
            at={`${at}.${i}`}
            top={false}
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
 * their own, never at the body's top (`top`). A field the screen sets
 * itself shows nothing.
 */
export function DoFieldInput({
  field,
  at,
  top,
  typed,
  onChange,
  env,
}: {
  readonly field: FormField;
  readonly at: string;
  /** Whether the field is one of the body's own, with no struct or row above it. */
  readonly top: boolean;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly env: FieldEnv;
}) {
  const id = useId();
  const { locale } = env;
  if (field.how.kind === "fixed" || env.hidden.has(at)) {
    return null;
  }
  const label = labelOf(locale, field.label);
  const help = helpText(locale, env.rowId, fieldHelpPart(field.path));
  const hint = hintOf(field);
  const shownHint =
    hint !== undefined && (help === null || HINT_WITH_HELP.has(field.how.kind))
      ? hint
      : null;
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
            top={false}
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
  const labelWords = (
    <>
      {label}
      {field.optional && (
        <span className="tw-ml-2 tw-font-normal tw-text-iron-400">
          {t(locale, "transactions.doScreen.optional")}
        </span>
      )}
    </>
  );
  return (
    <div data-field={field.path}>
      {!tick && item === undefined && (
        <label id={labelIdOf(id)} htmlFor={id} className={CHAIN_LABEL_CLASS}>
          {labelWords}
        </label>
      )}
      {/* A list has no one input to label: its words name its rows' group. */}
      {item !== undefined && (
        <p id={labelIdOf(id)} className={CHAIN_LABEL_CLASS}>
          {labelWords}
        </p>
      )}
      {item === undefined ? (
        <LeafInput
          field={field}
          at={at}
          top={top}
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
          labelledBy={labelIdOf(id)}
          typed={typed}
          onChange={onChange}
          env={env}
        />
      )}
      <div id={below}>
        {help !== null && <p className={CHAIN_HINT_CLASS}>{help}</p>}
        {shownHint !== null && (
          <p className={CHAIN_HINT_CLASS}>{t(locale, shownHint)}</p>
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
