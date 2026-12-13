"use client";

import type { ChangeEvent } from "react";

import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { DoField } from "@/lib/chain-transactions/do/entry";
import {
  itemKey,
  type AccountAnswer,
  type DocTyped,
  type Typed,
} from "@/lib/chain-transactions/do/fieldValues";

import { SayLine } from "../txUi";

import { sayText } from "./doWords";

/**
 * The inputs of a /transactions/do form, one per kind of field (entry.ts
 * `DoField`), each holding what the person typed or picked (fieldValues.ts
 * `Typed`). The form reads the body from them; they never write it.
 */

/** One item a pick field offers. */
export type PickItem = ReturnType<
  Extract<DoField, { kind: "pick" }>["items"]
>[number];

/** What every input gets: its id, its words' locale, and whether the form is busy. */
interface InputBase {
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly busy: boolean;
  /** The id of the lines under it: its help, its hint and its problem. */
  readonly describedBy: string;
}

const textOf = (typed: Typed): string =>
  typeof typed === "string" ? typed : "";

/** The shape each text-like kind is typed in. */
const SHAPES: Readonly<
  Record<
    string,
    {
      readonly type: "text" | "date" | "datetime-local";
      readonly mode: "text" | "decimal" | "numeric";
      readonly mono: boolean;
    }
  >
> = {
  wallet: { type: "text", mode: "text", mono: true },
  identity: { type: "text", mode: "text", mono: false },
  account: { type: "text", mode: "text", mono: false },
  amount: { type: "text", mode: "decimal", mono: false },
  number: { type: "text", mode: "numeric", mono: false },
  day: { type: "date", mode: "text", mono: false },
  timeS: { type: "datetime-local", mode: "text", mono: false },
  timeMs: { type: "datetime-local", mode: "text", mono: false },
  text: { type: "text", mode: "text", mono: false },
  handle: { type: "text", mode: "text", mono: false },
};

/** A text-like field: an address, a figure, a date, a handle or words. */
export function DoTextInput({
  id,
  busy,
  describedBy,
  kind,
  typed,
  onChange,
}: Omit<InputBase, "locale"> & {
  readonly kind: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  const shape = SHAPES[kind] ?? SHAPES["text"];
  return (
    <input
      id={id}
      type={shape?.type ?? "text"}
      inputMode={shape?.mode ?? "text"}
      className={`${CHAIN_INPUT_CLASS} ${shape?.mono === true ? "tw-font-mono" : ""}`}
      value={textOf(typed)}
      disabled={busy}
      autoComplete="off"
      spellCheck={false}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/**
 * An identity or a wallet, typed as a handle, an ID or an address. The
 * form looks each one up once typing stops (useAccountLookups); a handle
 * found shows under it.
 */
export function DoAccountInput({
  locale,
  id,
  busy,
  describedBy,
  kind,
  typed,
  onChange,
  answer,
}: InputBase & {
  readonly kind: string;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly answer: AccountAnswer | undefined;
}) {
  const handle = answer?.handle;
  const found = typeof handle === "object" ? handle : null;
  const foundHandle = found?.handle ?? null;
  return (
    <>
      <DoTextInput
        id={id}
        busy={busy}
        describedBy={describedBy}
        kind={kind}
        typed={typed}
        onChange={onChange}
      />
      {foundHandle !== null && (
        <p className={CHAIN_HINT_CLASS} data-found="">
          {t(
            locale,
            found?.kind === "shared"
              ? "transactions.doScreen.account.shared"
              : "transactions.doScreen.account.identity",
            { handle: `@${foundHandle}` }
          )}
        </p>
      )}
    </>
  );
}

/** A tick: on is 1 (or true), off is 0. */
export function DoTickInput({
  locale,
  id,
  busy,
  describedBy,
  label,
  typed,
  onChange,
}: InputBase & {
  readonly label: MessageKey;
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  return (
    <label
      htmlFor={id}
      className="tw-flex tw-cursor-pointer tw-items-center tw-gap-3 tw-text-sm tw-text-iron-100"
    >
      <input
        id={id}
        type="checkbox"
        className="tw-h-4 tw-w-4"
        checked={typed === true}
        disabled={busy}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
      />
      {t(locale, label)}
    </label>
  );
}

/** One of a field's choices, by their words. */
export function DoChoiceInput({
  locale,
  id,
  busy,
  describedBy,
  choices,
  typed,
  onChange,
}: InputBase & {
  readonly choices: readonly {
    readonly value: number;
    readonly words: MessageKey;
  }[];
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  return (
    <select
      id={id}
      className={CHAIN_INPUT_CLASS}
      value={textOf(typed)}
      disabled={busy}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{t(locale, "transactions.doScreen.choose")}</option>
      {choices.map((choice) => (
        <option key={choice.value} value={String(choice.value)}>
          {t(locale, choice.words)}
        </option>
      ))}
    </select>
  );
}

/**
 * One of the items the entry's reads give, each in its own words; picking
 * one may fill in other fields too (`onPick`).
 */
export function DoPickInput({
  locale,
  id,
  busy,
  describedBy,
  items,
  typed,
  onChange,
  onPick,
}: InputBase & {
  readonly items: readonly PickItem[];
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
  readonly onPick: (item: PickItem) => void;
}) {
  if (items.length === 0) {
    return (
      <p id={id} className="tw-m-0 tw-text-sm tw-text-iron-300" data-pick-none="">
        {t(locale, "transactions.doScreen.pickNone")}
      </p>
    );
  }
  const chosen = textOf(typed);
  return (
    <div
      id={id}
      role="radiogroup"
      aria-describedby={describedBy}
      className="tw-flex tw-flex-col tw-gap-2"
    >
      {items.map((item, i) => {
        // An item's own key, never its value: two items may share a value
        // and differ in what they set (fieldValues.ts itemKey).
        const key = itemKey(item);
        return (
          <label
            key={key}
            htmlFor={`${id}-${i}`}
            className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-100 has-[:checked]:tw-border-primary-400/60"
          >
            <input
              id={`${id}-${i}`}
              type="radio"
              name={id}
              className="tw-mt-1 tw-h-4 tw-w-4"
              checked={chosen === key}
              disabled={busy}
              onChange={() => {
                onChange(key);
                onPick(item);
              }}
            />
            <span>{sayText(locale, item.say)}</span>
          </label>
        );
      })}
    </div>
  );
}

/** An operation the chain runs, by its code and its record's name. */
export interface OpChoice {
  readonly code: string;
  readonly label: string;
}

/** Kinds of transaction: ticks for a list, one choice for a single one. */
export function DoOpsInput({
  locale,
  id,
  busy,
  describedBy,
  many,
  ops,
  typed,
  onChange,
}: InputBase & {
  readonly many: boolean;
  readonly ops: readonly OpChoice[];
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  if (!many) {
    return (
      <select
        id={id}
        className={CHAIN_INPUT_CLASS}
        value={textOf(typed)}
        disabled={busy}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{t(locale, "transactions.doScreen.choose")}</option>
        {ops.map((op) => (
          <option key={op.code} value={op.code}>
            {op.label}
          </option>
        ))}
      </select>
    );
  }
  const ticked = new Set(Array.isArray(typed) ? typed.map(textOf) : []);
  return (
    <div
      id={id}
      role="group"
      aria-describedby={describedBy}
      className="tw-grid tw-max-h-72 tw-gap-2 tw-overflow-y-auto tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3 sm:tw-grid-cols-2"
    >
      {ops.map((op) => (
        <label
          key={op.code}
          className="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-text-iron-100"
        >
          <input
            type="checkbox"
            className="tw-h-4 tw-w-4"
            checked={ticked.has(op.code)}
            disabled={busy}
            onChange={(event) => {
              const next = new Set(ticked);
              if (event.target.checked) {
                next.add(op.code);
              } else {
                next.delete(op.code);
              }
              onChange([...next]);
            }}
          />
          {op.label}
        </label>
      ))}
    </div>
  );
}

const isDoc = (typed: Typed): typed is DocTyped =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "bytes" in typed;

const isKept = (typed: Typed): boolean =>
  typeof typed === "object" &&
  typed !== null &&
  !Array.isArray(typed) &&
  "kept" in typed;

/**
 * A document: a file, or text pasted in. The page names it by its own
 * fingerprint and keeps it in the 6529 Network's store when the change is
 * checked, before anything is signed.
 */
export function DoDocumentInput({
  locale,
  id,
  busy,
  describedBy,
  typed,
  onChange,
}: InputBase & {
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  const doc = isDoc(typed) ? typed : null;
  const fileName = doc?.name ?? null;
  const pasted =
    doc !== null && fileName === null ? new TextDecoder().decode(doc.bytes) : "";
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file === undefined) {
      return;
    }
    void file.arrayBuffer().then((buffer) =>
      onChange({ name: file.name, bytes: new Uint8Array(buffer) })
    );
  };
  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      {isKept(typed) && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-300" data-doc-kept="">
          {t(locale, "transactions.doScreen.document.kept")}
        </p>
      )}
      <input
        id={id}
        type="file"
        className="tw-text-sm tw-text-iron-200"
        disabled={busy}
        aria-describedby={describedBy}
        onChange={onFile}
      />
      {fileName !== null && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200" data-doc-file="">
          {t(locale, "transactions.doScreen.document.file", {
            name: fileName,
          })}
        </p>
      )}
      <label htmlFor={`${id}-text`} className={CHAIN_HINT_CLASS}>
        {t(locale, "transactions.doScreen.document.paste")}
      </label>
      <textarea
        id={`${id}-text`}
        className={`${CHAIN_INPUT_CLASS} tw-min-h-24`}
        value={pasted}
        disabled={busy}
        onChange={(event) =>
          onChange(
            event.target.value === ""
              ? null
              : {
                  name: null,
                  bytes: new TextEncoder().encode(event.target.value),
                }
          )
        }
      />
    </div>
  );
}

/** A field's problem, or the wait for a lookup, under it. */
export function DoFieldNote({
  locale,
  problem,
  waiting,
}: {
  readonly locale: SupportedLocale;
  readonly problem: { readonly words: MessageKey; readonly values?: Readonly<Record<string, string | number>> } | null;
  readonly waiting: boolean;
}) {
  if (problem !== null) {
    return (
      <SayLine
        locale={locale}
        say={{
          tone: "bad",
          key: problem.words,
          ...(problem.values === undefined ? {} : { values: problem.values }),
        }}
      />
    );
  }
  return waiting ? (
    <p role="status" className={CHAIN_HINT_CLASS}>
      {t(locale, "transactions.send.to.checking")}
    </p>
  ) : null;
}
