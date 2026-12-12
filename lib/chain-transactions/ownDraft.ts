import type { Hex } from "viem";

import { toHex, zeroValue } from "@/lib/chain/codec/ce";
import {
  encodeUnsignedTx,
  TX_HEADER,
  type TxHeader,
} from "@/lib/chain/codec/envelope";
import type { CeType, StructType } from "@/lib/chain/codec/schema";
import type { ChainTypedData } from "@/lib/chain-identity/gateway";
import type { PinnedTypes } from "@/lib/chain-identity/typedDataTypes";

import type { DraftAsk, DraftCheckContext } from "./draftAsk";
import { wordOf, ZERO32 } from "./draftHeader";
import { SIGNED_OPS } from "./signedOps";
import { type Fields, lower, nodeValue } from "./typedValues";

/**
 * The page's own copy of a draft (checkedDraft.ts): its typed data, built
 * from the ask and the node's header, and its bytes, which the page
 * encodes itself.
 *
 * Part of the draft check: only lib/chain-transactions/ imports it; a
 * screen imports checkedDraft or flow.
 */

/** The domain's fields, frozen: the check compares the node's with these. */
export const DOMAIN_FIELDS: Fields = Object.freeze([
  Object.freeze({ name: "name", type: "string" }),
  Object.freeze({ name: "version", type: "string" }),
  Object.freeze({ name: "salt", type: "bytes32" }),
]);

/** A typed-data value as the codec takes it: wide integers as bigint. */
function ceValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return type.bits > 32 ? BigInt(String(value)) : Number(value);
    case "list":
    case "set":
      return (value as unknown[]).map((item) => ceValue(type.item, item));
    case "optional":
      return ceValue(type.inner, value);
    case "struct":
      return ceStruct(type, value);
    case "bool":
    case "string":
      return value;
    case "address":
    case "bytes":
    case "bytesN":
      return lower(String(value));
  }
}

function ceStruct(type: StructType, value: unknown): Record<string, unknown> {
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    type.fields.map(([name, inner]) => [name, ceValue(inner, record[name])])
  );
}

/** The transaction's bytes up to its body, as the page encodes them. */
export function ownUnsigned(
  opType: DraftAsk["opType"],
  typed: ChainTypedData
): Hex | null {
  const op = SIGNED_OPS[opType].codec;
  try {
    return toHex(
      encodeUnsignedTx({
        networkId: lower(typed.domain.salt) as Hex,
        header: ceStruct(TX_HEADER, typed.message["header"]) as TxHeader,
        op,
        body: ceStruct(op.body, typed.message["body"]),
      })
    );
  } catch {
    return null;
  }
}

/** The body asked, with each optional field left out written as its zero. */
export function filledBody(ask: DraftAsk) {
  const { codec, optional } = SIGNED_OPS[ask.opType];
  const out: Record<string, unknown> = { ...ask.body };
  for (const [name, type] of codec.body.fields) {
    if (optional.includes(name)) {
      out[name] ??= zeroValue(type);
    }
  }
  return out;
}

/** The typed data the page builds itself for `ask` from the node's header. */
export function pageTyped(
  ask: DraftAsk,
  primary: string,
  types: PinnedTypes,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): ChainTypedData {
  const sponsored = ask.feeMode === 1 && ask.sponsorRef !== undefined;
  const ownHeader = {
    ruleVersion: ctx.ruleVersion,
    principal: ask.principal ?? ZERO32,
    keyType: 1,
    keyId: wordOf(ask.signer),
    authRef: ZERO32,
    nonceLane: ask.nonceLane,
    nonce: header["nonce"],
    notBefore: header["notBefore"],
    expiresAt: header["expiresAt"],
    ethRefNumber: 0,
    ethRefHash: ZERO32,
    feeMode: sponsored ? 1 : 3,
    sponsorRef: sponsored ? ask.sponsorRef : ZERO32,
    maxFee: header["maxFee"],
    maxWork: header["maxWork"],
    tipPerRU: 0,
  };
  return {
    domain: {
      name: "6529 Network",
      version: "1",
      salt: lower(ctx.networkId ?? ZERO32) as Hex,
    },
    primaryType: primary,
    types: { EIP712Domain: DOMAIN_FIELDS, ...types },
    message: {
      header: nodeValue("TxHeader", ownHeader, types),
      body: nodeValue(`${primary}Body`, filledBody(ask), types),
    },
  };
}
