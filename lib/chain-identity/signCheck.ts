import { getAddress, isAddress, type Hex } from "viem";

import type { RecordSource } from "@/lib/chain-transactions/recordModel";

import type { ChainDraft } from "./gateway";
import { typedDataForSigning } from "./operation";
import { codeMeaning, type Meaning } from "./signCodes";

/**
 * What the check before signing shows of a draft, from the typed data the
 * wallet is given (typedDataForSigning: this site's pinned types for the
 * draft's checked primary type, and only their fields). The gateway's own
 * `types`, its `opName` and any field the pinned types don't name never
 * reach the screen: they aren't signed.
 */

/** One step into the signed message: a field, and an item of a list. */
export interface WalletStep {
  readonly name: string;
  /** The item's place in its list, from 0; none for a field. */
  readonly index?: number;
}

/** One value as the wallet writes it, and what it means if it is a code. */
export interface WalletValue {
  /**
   * Integers in decimal, an address as checksummed, hex and text as
   * signed.
   */
  readonly text: string;
  /** Empty where the value isn't a code, or its code has no meaning here. */
  readonly meaning: readonly Meaning[];
}

/** One line of the wallet's request: where it sits and its value. */
export interface WalletLine {
  readonly path: readonly WalletStep[];
  /**
   * One value, or each item of a list of plain values (none for an empty
   * list). Null where this page can't write one of them.
   */
  readonly values: readonly WalletValue[] | null;
}

type Signed = ReturnType<typeof typedDataForSigning>;

/** How one field of the signed message shows (walletLines). */
type FieldShape =
  | { readonly kind: "line"; readonly values: WalletLine["values"] }
  | { readonly kind: "struct"; readonly struct: string }
  | {
      readonly kind: "items";
      readonly struct: string;
      readonly items: readonly unknown[];
    };

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const ZERO_WORD = /^0x0{64}$/;

/** The typed data the wallet signs; null for a type this site doesn't sign. */
function signedOf(draft: ChainDraft): Signed | null {
  try {
    return typedDataForSigning(draft.typedData);
  } catch {
    return null;
  }
}

/**
 * The operation a signed primary type is: "RatingSet" is RATING_SET. Every
 * type this site pins is named this way on the 6529 Network.
 * @api Tests read it.
 */
export const opOfPrimaryType = (primaryType: string): string =>
  primaryType.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toUpperCase();

/** A signed value in the form the gateway's JSON gives it: integers as text. */
function jsonOf(value: unknown): unknown {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (Array.isArray(value)) {
    return value.map(jsonOf);
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, jsonOf(item)])
    );
  }
  return value;
}

/**
 * The transaction as its record will read it once it is signed: its type
 * from the signed primary type, the wallet that signs (the header's keyId,
 * for a wallet), the identity it acts for (the header's principal, none for
 * the zero word) and the body's signed fields. Null for a type this site
 * doesn't sign.
 */
export function draftSource(draft: ChainDraft): RecordSource | null {
  const signed = signedOf(draft);
  const body = signed?.message["body"];
  if (signed === null || !isRecord(body)) {
    return null;
  }
  const header = signed.message["header"];
  const keyId =
    isRecord(header) && typeof header["keyId"] === "string"
      ? header["keyId"].toLowerCase()
      : "";
  const principal =
    isRecord(header) && typeof header["principal"] === "string"
      ? header["principal"].toLowerCase()
      : "";
  const walletSigns = isRecord(header) && header["keyType"] === 1n;
  return {
    op: opOfPrimaryType(signed.primaryType),
    opType: null,
    opVersion: null,
    body: jsonOf(body) as Readonly<Record<string, unknown>>,
    signer:
      walletSigns && ADDRESS_WORD.test(keyId) ? `0x${keyId.slice(26)}` : null,
    principal:
      WORD.test(principal) && !ZERO_WORD.test(principal)
        ? (principal as Hex)
        : null,
    variantCase: null,
  };
}

/** One plain value as a wallet writes it, or null where this page can't. */
function scalarText(type: string, value: unknown): string | null {
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "number" && Number.isInteger(value)) {
    return BigInt(value).toString();
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "string") {
    return type === "address" && isAddress(value, { strict: false })
      ? getAddress(value)
      : value;
  }
  return null;
}

/**
 * Every value of the signed body, in the order the wallet shows them: one
 * line each, a struct's fields under its name, a list of structs item by
 * item, and a list of plain values on one line, as 6529 Desktop's request
 * view does. A value this page can't write still gets its line; a code
 * carries its meaning where the site defines one (signCodes).
 */
export function walletLines(draft: ChainDraft): WalletLine[] {
  const signed = signedOf(draft);
  if (signed === null) {
    return [];
  }
  const types: Readonly<
    Record<string, readonly { readonly name: string; readonly type: string }[]>
  > = signed.types;
  const lines: WalletLine[] = [];
  const valueOf = (
    struct: string,
    within: Readonly<Record<string, unknown>>,
    field: { readonly name: string },
    type: string,
    value: unknown
  ): WalletValue | null => {
    const text = scalarText(type, value);
    return text === null
      ? null
      : { text, meaning: codeMeaning(struct, field.name, value, within) };
  };
  /**
   * How a field shows: one line (a plain value, a list it can't read, an
   * empty list or a list of plain values), a struct's fields, or a list of
   * structs item by item.
   */
  const shapeOf = (
    struct: string,
    within: Readonly<Record<string, unknown>>,
    field: { readonly name: string; readonly type: string }
  ): FieldShape => {
    const item = within[field.name];
    if (!field.type.endsWith("[]")) {
      if (types[field.type] !== undefined) {
        return { kind: "struct", struct: field.type };
      }
      const one = valueOf(struct, within, field, field.type, item);
      return { kind: "line", values: one === null ? null : [one] };
    }
    const itemType = field.type.slice(0, -2);
    if (!Array.isArray(item)) {
      return { kind: "line", values: null };
    }
    if (types[itemType] !== undefined) {
      return item.length === 0
        ? { kind: "line", values: [] }
        : { kind: "items", struct: itemType, items: item };
    }
    const values = item.map((entry) =>
      valueOf(struct, within, field, itemType, entry)
    );
    const written = values.filter(
      (entry): entry is WalletValue => entry !== null
    );
    return {
      kind: "line",
      values: written.length === values.length ? written : null,
    };
  };
  const walk = (
    struct: string,
    value: unknown,
    path: readonly WalletStep[]
  ) => {
    const record = isRecord(value) ? value : {};
    for (const field of types[struct] ?? []) {
      const here = [...path, { name: field.name }];
      const shape = shapeOf(struct, record, field);
      if (shape.kind === "line") {
        lines.push({ path: here, values: shape.values });
      } else if (shape.kind === "struct") {
        walk(shape.struct, record[field.name], here);
      } else {
        shape.items.forEach((entry, index) =>
          walk(shape.struct, entry, [...path, { name: field.name, index }])
        );
      }
    }
  };
  walk(`${signed.primaryType}Body`, signed.message["body"], []);
  return lines;
}

/** The fee limit as it is signed, in base units; null where it can't be read. */
export function signedFeeLimit(draft: ChainDraft): bigint | null {
  const header = signedOf(draft)?.message["header"];
  const fee = isRecord(header) ? header["maxFee"] : undefined;
  return typeof fee === "bigint" ? fee : null;
}
