import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { eip712TypeName } from "@/lib/chain/codec/eip712";
import type { CeType, StructType } from "@/lib/chain/codec/schema";

import { wordsFor } from "../records";
import { fieldLabel, fieldSpec } from "../records/fields";
import type { FieldSpec } from "../records/types";
import { SIGNED_OPS } from "../signedOps";

import type { DoEntry, DoField } from "./entry";
import { readOrder } from "./fieldValues";

/**
 * The form a /transactions/do screen shows for an entry: one field for
 * each field of its operation's body, in the body's order, filled as the
 * entry says (`fields`), else as the field's record shows it (its display
 * kind, records/fields.ts), else left out where the operation lets a page
 * leave it out (signedOps.ts `optional`), which sends it as zero. A body
 * field none of these fills is named in `unfilled`, and the screen
 * refuses to sign until the entry fills it. A field an account field
 * writes its kind in shows nothing: that account field fills it; nor
 * does a field a pick's or a file's items fill (`fills`): the item
 * picked sets it.
 */

/** One field of the form, down to a struct's fields and a list's item. */
export interface FormField {
  /** Its name in the body, or in the struct that holds it. */
  readonly name: string;
  /** Where it sits: "scope.flags", "grantees[].id". */
  readonly path: string;
  /** Its type in the codec, an optional's own type unwrapped. */
  readonly type: CeType;
  readonly how: DoField;
  /** Its label: the record's word for the field. */
  readonly label: MessageKey;
  /** Whether it may be left empty, which sends it as zero. */
  readonly optional: boolean;
  /** A struct's fields, filled the same way. */
  readonly fields?: readonly FormField[];
  /** A list's item, filled the same way. */
  readonly item?: FormField;
  /** A list's most rows: the entry's `maxItems` and the codec's, the lower. */
  readonly maxItems?: number;
  /**
   * A money field filled as its record shows it, of the asset a body field
   * names. A record reads no asset's places, so the field takes only an
   * amount of $fake6529 (leafValues.ts amountOf); for any other asset, its
   * entry gives the places.
   */
  readonly recordMoney?: true;
}

export interface Form {
  readonly fields: readonly FormField[];
  /** Body fields left out, sent as zero. */
  readonly left: readonly string[];
  /**
   * Body fields the item picked sets: those a pick or a file field at the
   * body's top names in its `fills`. The form never shows them, and a pick
   * that doesn't set one is refused.
   */
  readonly fromPick: readonly string[];
  /**
   * Fields nothing fills, by path, and amounts whose asset or places no
   * field read before them gives: the entry can't be signed as written.
   */
  readonly unfilled: readonly string[];
}

const unwrap = (type: CeType): CeType =>
  type.kind === "optional" ? type.inner : type;

const isWord = (type: CeType): boolean =>
  type.kind === "bytesN" && type.size === 32;

/** A money field's asset: the field the record names, else the body's. */
function moneyAsset(
  spec: FieldSpec,
  names: ReadonlySet<string>
): string | undefined {
  if (spec.asset !== undefined) {
    return spec.asset;
  }
  return ["assetId", "payAsset"].find((name) => names.has(name));
}

/** How a field is filled from its record's display kind; null for none. */
function byShow(
  spec: FieldSpec,
  type: CeType,
  names: ReadonlySet<string>
): DoField | null {
  switch (spec.show) {
    case "account":
      if (type.kind === "address") {
        return { kind: "wallet" };
      }
      return isWord(type) ? { kind: "account" } : null;
    case "amount":
      return { kind: "amount" };
    case "money": {
      // A record reads no asset's places: it shows another asset's amount
      // in base units. The form takes only $fake6529 in such a field
      // (FormField `recordMoney`), which keeps its 18 places (amountScale).
      const asset = moneyAsset(spec, names);
      return asset === undefined
        ? { kind: "amount" }
        : { kind: "amount", asset, decimals: { places: 0 } };
    }
    case "units":
    case "number":
    case "signed":
      return { kind: "number" };
    case "document":
      return { kind: "document" };
    case "timeMs":
    case "timeS":
    case "day":
    case "handle":
    case "ops":
      return { kind: spec.show };
    case "text":
      return { kind: "text" };
    case "yesNo":
    case "bool":
      return { kind: "yesNo" };
    case "enum":
      return spec.words === undefined
        ? null
        : {
            kind: "choice",
            choices: Object.entries(spec.words).map(([value, words]) => ({
              value: Number(value),
              words,
            })),
          };
    // An ID, an asset, a list the record counts or a field it hides says
    // nothing of how it is typed: its entry says, or it is left out as
    // optional, or the screen can't fill it in.
    case "id":
    case "asset":
    case "count":
    case "hidden":
      return null;
  }
}

/**
 * How a field is filled from its record's display kind, where that kind
 * fits its type: a struct or a list is filled as its entry says, except a
 * list of kinds of transaction.
 */
function byShowFitting(
  spec: FieldSpec,
  type: CeType,
  names: ReadonlySet<string>
): DoField | null {
  const how = byShow(spec, type, names);
  return how !== null && fits(how.kind, type) ? how : null;
}

const isInt = (type: CeType): boolean =>
  type.kind === "uint" || type.kind === "int";

/** Whether a kind of field can write a value of `type`. */
function fits(kind: DoField["kind"], type: CeType): boolean {
  switch (kind) {
    case "wallet":
      return type.kind === "address" || isWord(type);
    case "account":
    case "identity":
    case "word":
      return isWord(type);
    case "text":
    case "handle":
      return type.kind === "string";
    case "document":
      return type.kind === "bytes";
    case "yesNo":
      return type.kind === "bool" || isInt(type);
    case "ops":
      return (
        isInt(type) ||
        ((type.kind === "list" || type.kind === "set") && isInt(type.item))
      );
    case "amount":
    case "number":
    case "day":
    case "timeS":
    case "timeMs":
    case "choice":
      return isInt(type);
    // Bits, so never a signed integer (entries.test.ts holds entries to it).
    case "flags":
      return type.kind === "uint";
    case "struct":
    case "list":
    case "pick":
    case "file":
    case "fixed":
      return false;
  }
}

/**
 * The fields an account field writes its kind in (`kinds.field`): each is
 * filled by that account field, so the form shows none of them.
 */
const besides = (
  declared: Readonly<Record<string, DoField>> | undefined
): ReadonlySet<string> =>
  new Set(
    Object.values(declared ?? {}).flatMap((how) =>
      how.kind === "account" && how.kinds !== undefined ? [how.kinds.field] : []
    )
  );

/**
 * The fields the items of the picks and files beside them set (`fills`):
 * the item picked fills each, so the form shows none of them.
 */
const fromItems = (
  declared: Readonly<Record<string, DoField>> | undefined
): ReadonlySet<string> =>
  new Set(
    Object.values(declared ?? {}).flatMap((how) =>
      how.kind === "pick" || how.kind === "file" ? (how.fills ?? []) : []
    )
  );

/**
 * A bytes field its record shows as text. Text goes into bytes only by an
 * encoding its entry gives (entry.ts "text" `bytes`), so the screen never
 * leaves such a field out on its own, even one it may leave out: it is
 * unfilled until the entry fills it, and nothing is signed.
 */
const textIntoBytes = (spec: FieldSpec, type: CeType): boolean =>
  spec.show === "text" && (type.kind === "bytes" || type.kind === "bytesN");

const SHARED_LABEL = (name: string): MessageKey =>
  `transactions.fields.${name}` as MessageKey;

/** A struct's own fields, each filled as `declared` says, else by its name. */
function structFields(
  path: string,
  type: StructType,
  declared: Readonly<Record<string, DoField>>,
  unfilled: string[]
): FormField[] {
  const names = new Set(type.fields.map(([name]) => name));
  const filledBeside = besides(declared);
  const byItem = fromItems(declared);
  return type.fields.flatMap(([name, raw]) => {
    if (filledBeside.has(name)) {
      return [];
    }
    if (byItem.has(name)) {
      // What a pick sets goes to the body's top only (fieldValues.ts), so
      // a pick in a struct can't fill the fields beside it.
      unfilled.push(`${path}.${name}`);
      return [];
    }
    const inner = unwrap(raw);
    const spec = fieldSpec({ name, type: eip712TypeName(raw) }, undefined);
    const how = declared[name] ?? byShowFitting(spec, inner, names);
    if (how === null) {
      unfilled.push(`${path}.${name}`);
      return [];
    }
    return [
      fieldOf({
        name,
        path: `${path}.${name}`,
        type: inner,
        how,
        label: SHARED_LABEL(name),
        optional: false,
        unfilled,
        fromRecord: declared[name] === undefined,
      }),
    ];
  });
}

/** Whether a field filled as its record shows it is a money field (byShow). */
const isRecordMoney = (how: DoField, fromRecord: boolean): boolean =>
  fromRecord && how.kind === "amount" && how.asset !== undefined;

/** A form field, its struct's fields and its list's item resolved too. */
function fieldOf(input: {
  readonly name: string;
  readonly path: string;
  readonly type: CeType;
  readonly how: DoField;
  readonly label: MessageKey;
  readonly optional: boolean;
  readonly unfilled: string[];
  /** Filled as its record shows it, the entry saying nothing of it. */
  readonly fromRecord?: boolean;
}): FormField {
  const { name, path, type, how, label, optional, unfilled } = input;
  const base = {
    name,
    path,
    type,
    how,
    label,
    optional,
    ...(isRecordMoney(how, input.fromRecord === true)
      ? { recordMoney: true as const }
      : {}),
  };
  if (how.kind === "struct" && type.kind === "struct") {
    return { ...base, fields: structFields(path, type, how.fields, unfilled) };
  }
  if (how.kind === "list" && (type.kind === "list" || type.kind === "set")) {
    const itemType = unwrap(type.item);
    return {
      ...base,
      maxItems: Math.min(how.maxItems ?? type.max, type.max),
      item: fieldOf({
        name,
        path: `${path}[]`,
        type: itemType,
        how: how.item,
        label,
        optional: false,
        unfilled,
      }),
    };
  }
  return base;
}

/**
 * The body's amounts whose asset or places come from a field the body
 * doesn't hold yet when the amount is read (fieldValues.ts readOrder): one
 * the screen sets itself (a fixed field, one the item picked sets, an
 * account's kind), one left out, or one read after the amount. Such an
 * amount would wait for it for ever, so the screen can't fill it in.
 */
function amountsOnLaterFields(fields: readonly FormField[]): string[] {
  // When a field is read: its turn (readOrder), then its place in the body.
  const turn = (field: FormField): number =>
    readOrder(field) * fields.length + fields.indexOf(field);
  const readBefore = (amount: FormField, name: string | undefined) => {
    if (name === undefined) {
      return true;
    }
    const other = fields.find((field) => field.name === name);
    return (
      other !== undefined &&
      other.how.kind !== "fixed" &&
      turn(other) < turn(amount)
    );
  };
  return fields.flatMap((field) => {
    const { how } = field;
    if (how.kind !== "amount") {
      return [];
    }
    const places =
      how.decimals !== undefined && "field" in how.decimals
        ? how.decimals.field
        : undefined;
    return readBefore(field, how.asset) && readBefore(field, places)
      ? []
      : [field.path];
  });
}

/** The form for `entry`: its operation's body, field by field. */
export function formOf(entry: DoEntry): Form {
  const signed = SIGNED_OPS[entry.op];
  const { codec } = signed;
  const own = wordsFor(codec.name)?.fields;
  const names = new Set(codec.body.fields.map(([name]) => name));
  const filledBeside = besides(entry.fields);
  const byItem = fromItems(entry.fields);
  const fields: FormField[] = [];
  const left: string[] = [];
  const fromPick: string[] = [];
  const unfilled: string[] = [];
  for (const [name, raw] of codec.body.fields) {
    if (filledBeside.has(name)) {
      continue;
    }
    if (byItem.has(name)) {
      // The item picked sets it. One the entry also fills itself is the
      // entry's own mistake, and the screen can't sign it as written.
      (entry.fields?.[name] === undefined ? fromPick : unfilled).push(name);
      continue;
    }
    const type = unwrap(raw);
    const spec = fieldSpec({ name, type: eip712TypeName(raw) }, own);
    const optional = signed.optional.includes(name);
    const declared = entry.fields?.[name];
    const how = declared ?? byShowFitting(spec, type, names);
    if (how !== null) {
      const label = fieldLabel({ name, type: eip712TypeName(raw) }, spec);
      const fromRecord = declared === undefined;
      fields.push(
        fieldOf({
          name,
          path: name,
          type,
          how,
          label,
          optional,
          unfilled,
          fromRecord,
        })
      );
    } else if (optional && !textIntoBytes(spec, type)) {
      left.push(name);
    } else {
      unfilled.push(name);
    }
  }
  unfilled.push(...amountsOnLaterFields(fields));
  return { fields, left, fromPick, unfilled };
}
