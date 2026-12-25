/**
 * 6529 AI's operations on the 6529 chain (module 0x10): the model list,
 * providers and their serving keys, and paid channels. Their codes, bodies
 * and list maxima are the AI family file's (lib/chain/codec/families/ai.ts),
 * copied there from the validator's schema registry; this file names them
 * for 6529 AI's reads, checks and IDs.
 *
 * Each runs at opVersion 1, signed by a wallet for itself: principal zero,
 * never an identity. SERVING_GRANT's body is a CE variant, a uint16 case
 * then the case's own fields, and each case is its own EIP-712 primary
 * type (`schema.rs` SERVING_GRANT_CASES).
 */
import { keccak256, type Hex } from "viem";

import { CeWriter, toHex } from "@/lib/chain/codec/ce";
import { TX_HEADER } from "@/lib/chain/codec/envelope";
import { AI_FAMILY } from "@/lib/chain/codec/families/ai";
import { derivedId, objectId } from "@/lib/chain/codec/ids";
import type { OperationSchema } from "@/lib/chain/codec/ops";
import type { StructType, ValueOf } from "@/lib/chain/codec/schema";
import { struct, u16 } from "@/lib/chain/codec/schema";

export { AI_LIST_MAX } from "@/lib/chain/codec/families/ai";

/** The operations' names (chain-tx `ops.rs`). */
export type AiOpName =
  | "MODEL_REGISTER"
  | "MODEL_WITHDRAW"
  | "PROVIDER_REGISTER"
  | "PROVIDER_UPDATE"
  | "SERVING_GRANT"
  | "CHANNEL_OPEN"
  | "CHANNEL_CLAIM"
  | "CHANNEL_CLOSE_COOP";

const FAMILY = AI_FAMILY.ops;

// ------------------------------------------------------------- the bodies

export const MODEL_REGISTER_BODY = FAMILY.MODEL_REGISTER.codec.body;
export const MODEL_WITHDRAW_BODY = FAMILY.MODEL_WITHDRAW.codec.body;
export const PROVIDER_UPDATE_BODY = FAMILY.PROVIDER_UPDATE.codec.body;
export const SERVING_GRANT_OWN_BODY = FAMILY.SERVING_GRANT_OWN.codec.body;
export const CHANNEL_OPEN_BODY = FAMILY.CHANNEL_OPEN.codec.body;
export const CHANNEL_CLAIM_BODY = FAMILY.CHANNEL_CLAIM.codec.body;
export const CHANNEL_CLOSE_COOP_BODY = FAMILY.CHANNEL_CLOSE_COOP.codec.body;

export type ModelRegisterBody = ValueOf<typeof MODEL_REGISTER_BODY>;
export type ModelWithdrawBody = ValueOf<typeof MODEL_WITHDRAW_BODY>;
export type ProviderUpdateBody = ValueOf<typeof PROVIDER_UPDATE_BODY>;
export type ServingGrantOwnBody = ValueOf<typeof SERVING_GRANT_OWN_BODY>;
export type ChannelOpenBody = ValueOf<typeof CHANNEL_OPEN_BODY>;
export type ChannelClaimBody = ValueOf<typeof CHANNEL_CLAIM_BODY>;
export type ChannelCloseCoopBody = ValueOf<typeof CHANNEL_CLOSE_COOP_BODY>;

// ------------------------------------------------------------- the table

/** One of the operations at opVersion 1, or one case of a variant body. */
export interface AiOperation<B extends StructType = StructType> {
  readonly name: AiOpName;
  readonly opType: number;
  readonly opVersion: 1;
  /** EIP-712 primary type, `<Name>(TxHeader header,<Name>Body body)`. */
  readonly primaryType: string;
  readonly body: B;
  /** The uint16 a variant body starts with; null for a plain body. */
  readonly variantCase: number | null;
}

/** The family file's operation or form, as `name` here. */
function aiOperation<const B extends StructType>(
  name: AiOpName,
  codec: OperationSchema<B>
): AiOperation<B> {
  return {
    name,
    opType: codec.opType,
    opVersion: 1,
    primaryType: codec.primaryType,
    body: codec.body,
    variantCase: codec.variantCase ?? null,
  };
}

export const MODEL_REGISTER = aiOperation(
  "MODEL_REGISTER",
  FAMILY.MODEL_REGISTER.codec
);
export const MODEL_WITHDRAW = aiOperation(
  "MODEL_WITHDRAW",
  FAMILY.MODEL_WITHDRAW.codec
);
export const PROVIDER_REGISTER = aiOperation(
  "PROVIDER_REGISTER",
  FAMILY.PROVIDER_REGISTER.codec
);
export const PROVIDER_UPDATE = aiOperation(
  "PROVIDER_UPDATE",
  FAMILY.PROVIDER_UPDATE.codec
);
export const SERVING_GRANT_POST = aiOperation(
  "SERVING_GRANT",
  FAMILY.SERVING_GRANT_POST.codec
);
export const SERVING_GRANT_OWN = aiOperation(
  "SERVING_GRANT",
  FAMILY.SERVING_GRANT_OWN.codec
);
export const CHANNEL_OPEN = aiOperation(
  "CHANNEL_OPEN",
  FAMILY.CHANNEL_OPEN.codec
);
export const CHANNEL_CLAIM = aiOperation(
  "CHANNEL_CLAIM",
  FAMILY.CHANNEL_CLAIM.codec
);
export const CHANNEL_CLOSE_COOP = aiOperation(
  "CHANNEL_CLOSE_COOP",
  FAMILY.CHANNEL_CLOSE_COOP.codec
);

/** Every operation and case here, by its primary type. */
export const AI_OPERATIONS: readonly AiOperation[] = [
  MODEL_REGISTER,
  MODEL_WITHDRAW,
  PROVIDER_REGISTER,
  PROVIDER_UPDATE,
  SERVING_GRANT_POST,
  SERVING_GRANT_OWN,
  CHANNEL_OPEN,
  CHANNEL_CLAIM,
  CHANNEL_CLOSE_COOP,
];

/** `<Op>(TxHeader header,<Op>Body body)`, the struct a wallet signs. */
export function aiPrimaryStruct(op: AiOperation): StructType {
  return struct(op.primaryType, [
    ["header", TX_HEADER],
    ["body", op.body],
  ]);
}

/**
 * The body's CE as the transaction carries it after its opType and
 * opVersion: a variant's case first, then the fields.
 */
export function aiBodyCe<B extends StructType>(
  op: AiOperation<B>,
  body: ValueOf<B>
): Hex {
  const writer = new CeWriter();
  if (op.variantCase !== null) {
    writer.write(u16, op.variantCase);
  }
  writer.write(op.body, body, ["body"]);
  return toHex(writer.bytes());
}

// ------------------------------------------------------------------- ids

/** The record families a model entry and a channel are kept in (`ids.rs`). */
const MODEL_ENTRY_KIND = 0x1201;
const CHANNEL_KIND = 0x1204;

/**
 * A model entry's ID: `DerivedId(keccak256 of the MODEL_REGISTER body's
 * CE, 0, 0x1201)`. It binds every field, so a listing that differs in any
 * field is another entry, and the same listing twice is the same one.
 */
export function modelIdOf(body: ModelRegisterBody): Hex {
  return derivedId(
    keccak256(aiBodyCe(MODEL_REGISTER, body)),
    0n,
    MODEL_ENTRY_KIND
  );
}

/** A channel's ID: `ObjectId(txId, 0, 0x1204)` of the CHANNEL_OPEN that made it. */
export function channelIdOf(openTxId: Hex): Hex {
  return objectId(openTxId, 0, CHANNEL_KIND);
}

/** The state key of a channel's record: its family, then its ID. */
export function channelStateKey(channelId: Hex): Hex {
  return `0x${CHANNEL_KIND.toString(16).padStart(4, "0")}${channelId.slice(2).toLowerCase()}`;
}
