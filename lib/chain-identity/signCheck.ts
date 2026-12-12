import type { Hex } from "viem";

import type { RecordSource } from "@/lib/chain-transactions/recordModel";

import type { ChainDraft } from "./gateway";

/**
 * What the check before signing shows of a draft, worked out from the
 * draft alone: the transaction the record will name (its type, the
 * wallet, the identity and the body as signed), the fee limit as signed,
 * and the lines the wallet's signature request shows.
 */

/** One line of the wallet's signature request, as the wallet writes it. */
export type WalletRow =
  | {
      readonly kind: "value";
      /** The field's name under Message › body. */
      readonly field: string;
      /** Its value as the wallet writes it. */
      readonly raw: string;
    }
  | {
      readonly kind: "list";
      readonly field: string;
      /** How many items the list holds. */
      readonly count: number;
    };

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ADDRESS_WORD = /^0x0{24}[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;
const ZERO_WORD = /^0x0{64}$/;
const DECIMAL = /^\d{1,78}$/;

/** The signed message's header, or null when the draft carries none. */
function draftHeader(
  draft: ChainDraft
): Readonly<Record<string, unknown>> | null {
  const header = draft.typedData?.message?.["header"];
  return isRecord(header) ? header : null;
}

/** The signed message's body, or null when the draft carries none. */
function draftBody(
  draft: ChainDraft
): Readonly<Record<string, unknown>> | null {
  const body = draft.typedData?.message?.["body"];
  return isRecord(body) ? body : null;
}

/**
 * The transaction as the record will read it once it is signed: its type,
 * the wallet that signs (the header's keyId, for a wallet), the identity
 * it acts for (the header's principal, none for the zero word) and its
 * body. Null where the draft lacks its type or body.
 */
export function draftSource(draft: ChainDraft): RecordSource | null {
  const body = draftBody(draft);
  if (body === null || draft.opName === null || draft.opName === undefined) {
    return null;
  }
  const header = draftHeader(draft);
  const keyId =
    typeof header?.["keyId"] === "string" ? header["keyId"].toLowerCase() : "";
  const principal =
    typeof header?.["principal"] === "string"
      ? header["principal"].toLowerCase()
      : "";
  const walletSigns = header?.["keyType"] === 1 || header?.["keyType"] === "1";
  return {
    op: draft.opName,
    opType: draft.opType,
    opVersion: draft.opVersion,
    body,
    signer:
      walletSigns && ADDRESS_WORD.test(keyId)
        ? (`0x${keyId.slice(26)}` as Hex)
        : null,
    principal:
      WORD.test(principal) && !ZERO_WORD.test(principal)
        ? (principal as Hex)
        : null,
    variantCase: null,
  };
}

/** A value as a wallet writes it: numbers in full, hex and text as given. */
function rawOf(value: unknown): string | null {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" && Number.isSafeInteger(value)) {
    return String(value);
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return null;
}

/**
 * The body's lines in the wallet's signature request, in the order its
 * EIP-712 type lists them: each value as the wallet writes it, and each
 * list by how many items it holds. A nested struct (PTDH_GRANT's scope)
 * shows its own fields' lines under its name.
 */
export function walletRows(draft: ChainDraft): WalletRow[] {
  const body = draftBody(draft);
  const typedData = draft.typedData;
  if (body === null || typedData === undefined) {
    return [];
  }
  const bodyType = typedData.types?.[`${typedData.primaryType}Body`];
  const rows: WalletRow[] = [];
  const walk = (
    fields: readonly { readonly name: string; readonly type: string }[],
    value: Readonly<Record<string, unknown>>,
    prefix: string
  ) => {
    for (const field of fields) {
      const name = `${prefix}${field.name}`;
      const item = value[field.name];
      if (field.type.endsWith("[]")) {
        rows.push({
          kind: "list",
          field: name,
          count: Array.isArray(item) ? item.length : 0,
        });
        continue;
      }
      const nested = typedData.types?.[field.type];
      if (nested !== undefined && isRecord(item)) {
        walk(nested, item, `${name}.`);
        continue;
      }
      const raw = rawOf(item);
      if (raw !== null) {
        rows.push({ kind: "value", field: name, raw });
      }
    }
  };
  walk(bodyType ?? [], body, "");
  return rows;
}

/** The fee limit as the signed header writes it, in base units. */
export function signedMaxFee(draft: ChainDraft): string | null {
  const raw = rawOf(draftHeader(draft)?.["maxFee"]);
  return raw !== null && DECIMAL.test(raw) ? raw : null;
}
