import type { Hex } from "viem";

import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import {
  bodyFields,
  opNameOf,
  schemaFor,
  type OpField,
  type OpSchema,
} from "./opSchema";
import { fieldLabel, fieldSpec } from "./records/fields";
import { recordKey, refusalKey, wordsFor } from "./records";
import {
  bodyReader,
  isZeroWord,
  type BodyReader,
  type RecordPart,
} from "./records/types";
import { detailValue, intOf, type DetailValue } from "./records/values";

/**
 * One plain record for any transaction: what it did in one sentence, who
 * did it, and each value it signed under a plain name. The sentence and
 * the names are its type's (records/*.ts and their message files); the
 * values come from its body as GET /v1/ops's schema names its fields.
 *
 * Its sources, best first: the chain's own read of the transaction (GET
 * /v1/tx/{id}, its `row` where the node gives one), then what this
 * browser kept of one it signed. With neither, the record says only what
 * kind of transaction it is.
 */

/** What is known of a transaction beyond its state. */
export interface RecordSource {
  /** The operation's name; null where only its code is known. */
  readonly op: string | null;
  readonly opType: number | null;
  readonly opVersion: number | null;
  readonly body: Readonly<Record<string, unknown>> | null;
  /** The wallet that signed it. */
  readonly signer: Hex | null;
  /** The identity it acted for; null for a wallet acting for itself or unknown. */
  readonly principal: Hex | null;
  /**
   * A variant body's case, where the read names it: its variantCase, or
   * its action's "opType/opVersion".
   */
  readonly variantCase?: number | string | null;
}

/** Done: in a block and through. Tried: refused in its block. Asked: the rest. */
export type RecordOutcome = "done" | "asked" | "tried";

export type { DetailValue } from "./records/values";

export interface RecordDetail {
  readonly name: string;
  readonly label: MessageKey;
  readonly value: DetailValue;
}

export interface RecordModel {
  readonly op: string | null;
  /** The record's title. */
  readonly label: MessageKey;
  /** What it did, or what was asked, after `who`. */
  readonly what: {
    readonly key: MessageKey;
    readonly values: Readonly<Record<string, RecordPart>>;
  };
  readonly outcome: RecordOutcome;
  /** Who did it: the identity it acted for, else the wallet; null unknown. */
  readonly who: RecordPart | null;
  readonly details: readonly RecordDetail[];
  /** Why the chain refused it in its block, in words, where known. */
  readonly refusal: MessageKey | null;
  /** The node's own words for a refusal this page has none for. */
  readonly refusalText: string | null;
  /** Sent only by validators or the network. */
  readonly byValidators: boolean;
  /** Usually sent by validators' software; any wallet may send it. */
  readonly usuallyValidators: boolean;
}

const UNKNOWN = "transactions.records.unknown";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The details list: each shown field the body holds, in the schema's order. */
function detailsOf(input: {
  readonly op: string | null;
  readonly fields: readonly OpField[];
  readonly body: Readonly<Record<string, unknown>>;
  readonly reader: BodyReader;
  readonly locale: SupportedLocale;
  readonly schemas: readonly OpSchema[];
  readonly currency: Hex | null;
}): RecordDetail[] {
  const { body, reader } = input;
  const own = wordsFor(input.op)?.fields;
  const out: RecordDetail[] = [];
  for (const field of input.fields) {
    const spec = fieldSpec(field, own);
    // A hidden field shows only through words of its own (`format`).
    const shown =
      (spec.show !== "hidden" || spec.format !== undefined) &&
      spec.when?.(reader) !== false &&
      Object.hasOwn(body, field.name);
    const value = shown
      ? detailValue({
          spec,
          value: body[field.name],
          locale: input.locale,
          schemas: input.schemas,
          body: reader,
          currency: input.currency,
        })
      : null;
    if (value !== null) {
      out.push({ name: field.name, label: fieldLabel(field, spec), value });
    }
  }
  return out;
}

/** The outcome from the chain's state for it. */
export function outcomeOf(state: string | null): RecordOutcome {
  if (state === "failed") {
    return "tried";
  }
  return state === "final" || state === "in_block" ? "done" : "asked";
}

/**
 * The record of a transaction from what is known of it (`source`), its
 * state as the chain reads it (`state`: final, in_block, failed, or any
 * other for one no block holds), and its result where it failed.
 */
export function recordModel(input: {
  readonly source: RecordSource;
  readonly state: string | null;
  readonly result?: {
    readonly code?: unknown;
    readonly name?: unknown;
    readonly words?: unknown;
  } | null;
  readonly schemas: readonly OpSchema[];
  readonly locale: SupportedLocale;
  /** The network's currency asset (GET /v1/ops); null where not read. */
  readonly currency?: Hex | null;
}): RecordModel {
  const { source, schemas, locale } = input;
  const currency = input.currency?.toLowerCase() as Hex | undefined;
  const op =
    source.op ??
    (source.opType === null ? null : opNameOf(source.opType, schemas));
  const opWords = wordsFor(op);
  const outcome = outcomeOf(input.state);
  const refusal =
    outcome === "tried" ? refusalKey(op, input.result ?? null) : null;
  const nodeWords = input.result?.words;
  const refusalText =
    outcome === "tried" &&
    refusal === null &&
    typeof nodeWords === "string" &&
    nodeWords !== ""
      ? nodeWords
      : null;
  const form = outcome === "done" ? "did" : "ask";
  const body = source.body;
  const reader = bodyReader(body);
  const whoId = source.principal ?? source.signer;
  const who: RecordPart | null = whoId === null ? null : { account: whoId };

  if (op === null || opWords === null) {
    return {
      op,
      label: `${UNKNOWN}.label` as MessageKey,
      what: { key: `${UNKNOWN}.${form}` as MessageKey, values: {} },
      outcome,
      who,
      details: [],
      refusal,
      refusalText,
      byValidators: false,
      usuallyValidators: false,
    };
  }

  const said =
    body === null
      ? null
      : (opWords.says?.(reader, { locale, currency: currency ?? null }) ??
        null);
  const schema = schemaFor(schemas, op, source.opVersion);
  const fields =
    schema === null || body === null
      ? []
      : (bodyFields(schema, body, source.variantCase) ?? []);
  return {
    op,
    label: recordKey(op, "label"),
    what: {
      key: recordKey(op, said === null ? form : `${form}.${said.variant}`),
      values: said?.values ?? {},
    },
    outcome,
    who,
    details:
      body === null
        ? []
        : detailsOf({
            op,
            fields,
            body,
            reader,
            locale,
            schemas,
            currency: currency ?? null,
          }),
    refusal,
    refusalText,
    byValidators: opWords.byValidators === true,
    usuallyValidators: opWords.usuallyValidators === true,
  };
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const WORD = /^0x[0-9a-fA-F]{64}$/;

/**
 * What the chain's read of a transaction says of it beyond its state:
 * its type by code, and, where the node gives the transaction's row
 * (`row`), its name, version, signer, identity and body.
 */
export function readSource(tx: unknown): RecordSource | null {
  if (!isRecord(tx)) {
    return null;
  }
  const row = isRecord(tx["row"]) ? tx["row"] : null;
  // A number, as GET /v1/ops gives it, or a 0x string; the row's where
  // the read has none.
  const opType = intOf(tx["opType"] ?? row?.["opType"]);
  const name = [row?.["name"], row?.["opName"], tx["opName"]].find(
    (v): v is string =>
      typeof v === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(v)
  );
  const body = [row?.["op"], row?.["body"]].find(isRecord) ?? null;
  const signer = isRecord(row?.["signer"]) ? row["signer"] : null;
  const signerAddress = [signer?.["address"], row?.["from"]].find(
    (v): v is string => typeof v === "string" && ADDRESS.test(v)
  );
  const principal = row?.["principal"];
  const version = intOf(row?.["opVersion"] ?? tx["opVersion"]);
  const variant = caseOf(row?.["variant"]);
  return {
    op: name ?? null,
    opType: opType === null ? null : Number(opType),
    opVersion: version === null ? null : Number(version),
    body,
    signer:
      signerAddress === undefined ? null : (signerAddress.toLowerCase() as Hex),
    principal:
      typeof principal === "string" &&
      WORD.test(principal) &&
      !isZeroWord(principal.toLowerCase())
        ? (principal.toLowerCase() as Hex)
        : null,
    variantCase: variant,
  };
}

/**
 * A variant body's case from the row's `variant`: {variantCase}, or the
 * pair form {opType, opVersion}; null for an ordinary body.
 */
function caseOf(variant: unknown): number | string | null {
  if (!isRecord(variant)) {
    return null;
  }
  const n = intOf(variant["variantCase"]);
  if (n !== null) {
    return Number(n);
  }
  const opType = intOf(variant["opType"]);
  const opVersion = intOf(variant["opVersion"]);
  return opType === null || opVersion === null
    ? null
    : `${Number(opType)}/${Number(opVersion)}`;
}

/**
 * Whether the node gave the transaction's row without what was signed: a
 * busy gateway answers so for a while, and asking again gives it.
 */
export function rowLacksBody(tx: unknown): boolean {
  if (!isRecord(tx) || !isRecord(tx["row"])) {
    return false;
  }
  const row = tx["row"];
  return !isRecord(row["op"]) && !isRecord(row["body"]);
}

/** The read's source, with what this browser kept filling what it lacks. */
export function mergeSources(
  read: RecordSource | null,
  kept: RecordSource | null
): RecordSource | null {
  if (read === null) {
    return kept;
  }
  if (kept === null) {
    return read;
  }
  // The chain's values win wherever it gives them.
  return {
    op: read.op ?? kept.op,
    opType: read.opType ?? kept.opType,
    opVersion: read.opVersion ?? kept.opVersion,
    body: read.body ?? kept.body,
    signer: read.signer ?? kept.signer,
    principal: read.body === null ? kept.principal : read.principal,
    variantCase: read.variantCase ?? kept.variantCase ?? null,
  };
}
