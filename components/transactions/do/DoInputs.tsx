"use client";

import { useEffect, useRef, type ChangeEvent } from "react";

import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
} from "@/components/chain-identity/chainIdentityUi";
import { displayHandle } from "@/helpers/chainHandle";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type {
  DoMany,
  DoPickItem,
  DoSay,
} from "@/lib/chain-transactions/do/entry";
import type {
  AccountAnswer,
  DocTyped,
  Typed,
} from "@/lib/chain-transactions/do/fieldValues";
import { pickedKeys } from "@/lib/chain-transactions/do/picks";

import { SayLine } from "../txUi";

import { sayLine, sayText } from "./doWords";

/**
 * The inputs of a /transactions/do form, one per kind of field (entry.ts
 * `DoField`), each holding what the person typed or picked (fieldValues.ts
 * `Typed`). The form reads the body from them; they never write it.
 */

/** What every input gets: its id, its words' locale, and whether the form is busy. */
interface InputBase {
  readonly required?: boolean;
  readonly locale: SupportedLocale;
  readonly id: string;
  readonly busy: boolean;
  /** The id of the lines under it: its help, its hint and its problem. */
  readonly describedBy: string;
}

/** An input of one kind of field: what is typed in it, and its change. */
export interface KindInputProps extends InputBase {
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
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
  word: { type: "text", mode: "text", mono: true },
};

/** A text-like field: an address, a figure, a date, a handle or words. */
export function DoTextInput({
  required = false,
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
      required={required}
      id={id}
      type={shape?.type ?? "text"}
      // A time to the second: one a link or an item gives keeps its
      // seconds, and the browser takes it as it stands.
      step={shape?.type === "datetime-local" ? 1 : undefined}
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
  required = false,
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
        required={required}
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
            { handle: `@${displayHandle(foundHandle)}` }
          )}
        </p>
      )}
    </>
  );
}

/**
 * A tick: on is 1 (or true), off is 0. Its label is the field's words, as
 * every field's label reads them (doFormParts.ts labelOf).
 */
export function DoTickInput({
  id,
  busy,
  describedBy,
  label,
  typed,
  onChange,
}: InputBase & {
  readonly label: string;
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
      {label}
    </label>
  );
}

/** One of a field's choices, by their words. */
export function DoChoiceInput({
  required = false,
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
      required={required}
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

/** The keys picked after one item is ticked or unticked. */
const togglePick = (
  keys: readonly string[],
  key: string,
  on: boolean
): string[] =>
  on ? [...keys.filter((k) => k !== key), key] : keys.filter((k) => k !== key);

/** One item's words, its lines, and why it can't be picked if it can't. */
function PickWords({
  locale,
  item,
  place,
}: {
  readonly locale: SupportedLocale;
  readonly item: DoPickItem;
  readonly place: number | null;
}) {
  return (
    <span className="tw-flex tw-flex-col">
      <span>
        {place !== null && (
          <span className="tw-mr-2 tw-font-semibold" data-pick-place="">
            {t(locale, "transactions.doScreen.pickPlace", { place })}
          </span>
        )}
        {sayText(locale, item.say)}
      </span>
      {item.lines?.map((line, index) => (
        <span key={`${line.words}-${index}`} className="tw-text-iron-300">
          {sayText(locale, line)}
        </span>
      ))}
      {item.unavailable !== undefined && (
        <span className="tw-text-iron-400" data-pick-unavailable="">
          {sayText(locale, item.unavailable)}
        </span>
      )}
    </span>
  );
}

/**
 * The items a pick offers, each in its own words: one picked, or several
 * (`many`), listed in the items' order ("any") or in the order picked
 * ("ordered", each with its place). An item that can't be picked now
 * shows why. What an item sets in other fields is read from it with the
 * body (fieldValues.ts), never typed in; `onPick` only hears which item
 * was picked. Given `labelledBy`, the id of the field's label, the items'
 * group takes that label's name.
 */
export function DoPickInput({
  required = false,
  locale,
  id,
  busy,
  describedBy,
  labelledBy,
  items,
  many,
  typed,
  onChange,
  onPick,
}: KindInputProps & {
  readonly labelledBy?: string;
  readonly items: readonly DoPickItem[];
  readonly many?: DoMany;
  readonly onPick?: (item: DoPickItem) => void;
}) {
  if (items.length === 0) {
    return (
      <p
        id={id}
        className="tw-m-0 tw-text-sm tw-text-iron-300"
        data-pick-none=""
      >
        {t(locale, "transactions.doScreen.pickNone")}
      </p>
    );
  }
  const keys = pickedKeys(typed);
  return (
    <div
      id={id}
      role={many === undefined ? "radiogroup" : "group"}
      aria-required={many === undefined ? required : undefined}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="tw-flex tw-flex-col tw-gap-2"
    >
      {items.map((item, i) => {
        // An item's own key, never its value: two items may share a value
        // and differ in what they set.
        const { key } = item;
        const picked = keys.includes(key);
        const place =
          many === "ordered" && picked ? keys.indexOf(key) + 1 : null;
        return (
          <label
            key={key}
            htmlFor={`${id}-${i}`}
            className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-100 has-[:checked]:tw-border-primary-400/60"
          >
            <input
              id={`${id}-${i}`}
              type={many === undefined ? "radio" : "checkbox"}
              name={id}
              className="tw-mt-1 tw-h-4 tw-w-4"
              checked={picked}
              disabled={busy || (item.unavailable !== undefined && !picked)}
              onChange={(event) => {
                if (many === undefined) {
                  onChange(key);
                } else {
                  onChange(togglePick(keys, key, event.target.checked));
                }
                onPick?.(item);
              }}
            />
            <PickWords locale={locale} item={item} place={place} />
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

/**
 * Kinds of transaction: ticks for a list, named as a group by the field's
 * label (`labelledBy`), or one choice for a single one.
 */
export function DoOpsInput({
  required = false,
  locale,
  id,
  busy,
  describedBy,
  labelledBy,
  many,
  ops,
  typed,
  onChange,
}: InputBase & {
  readonly labelledBy: string;
  readonly many: boolean;
  readonly ops: readonly OpChoice[];
  readonly typed: Typed;
  readonly onChange: (typed: Typed) => void;
}) {
  if (!many) {
    return (
      <select
        required={required}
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
      aria-labelledby={labelledBy}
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
 * checked, before anything is signed. A file is read after it is chosen;
 * a read that finishes once text is pasted, another file is chosen or the
 * change is being checked is dropped, so the field keeps what was done last.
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
    doc !== null && fileName === null
      ? new TextDecoder().decode(doc.bytes)
      : "";
  // Counts what was done in the field; a file's read hands on its bytes
  // only if nothing was done since it began.
  const latest = useRef(0);
  useEffect(() => {
    if (busy) {
      latest.current += 1;
    }
  }, [busy]);
  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file === undefined) {
      return;
    }
    latest.current += 1;
    const mine = latest.current;
    void file.arrayBuffer().then((buffer) => {
      if (latest.current === mine) {
        onChange({ name: file.name, bytes: new Uint8Array(buffer) });
      }
    });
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
        onChange={(event) => {
          latest.current += 1;
          onChange(
            event.target.value === ""
              ? null
              : {
                  name: null,
                  bytes: new TextEncoder().encode(event.target.value),
                }
          );
        }}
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
  readonly problem: DoSay | null;
  readonly waiting: boolean;
}) {
  if (problem !== null) {
    return <SayLine locale={locale} say={sayLine(locale, problem, "bad")} />;
  }
  return waiting ? (
    <p role="status" className={CHAIN_HINT_CLASS}>
      {t(locale, "transactions.send.to.checking")}
    </p>
  ) : null;
}
