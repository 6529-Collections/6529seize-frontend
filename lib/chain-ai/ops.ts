/**
 * 6529 AI's operations on the 6529 chain (module 0x10): the model list,
 * providers and their serving keys, and paid channels. Field order, CE
 * types and list maxima are copied from the validator's schema registry,
 * chain-tx `schema.rs` at release 0.31.12 (`ai_models.rs`, `ai_ops.rs`,
 * `ai_channels.rs`), and match GET /v1/ops at rule version 16.
 *
 * Each runs at opVersion 1, signed by a wallet for itself: principal zero,
 * never an identity. SERVING_GRANT's body is a CE variant, a uint16 case
 * then the case's own fields, and each case is its own EIP-712 primary
 * type (`schema.rs` SERVING_GRANT_CASES).
 */
import { keccak256, type Hex } from "viem";

import { CeWriter, toHex } from "@/lib/chain/codec/ce";
import { TX_HEADER } from "@/lib/chain/codec/envelope";
import { derivedId, objectId } from "@/lib/chain/codec/ids";
import type { StructType, ValueOf } from "@/lib/chain/codec/schema";
import {
  address,
  bytes,
  bytes32,
  cidBytes,
  list,
  struct,
  u128,
  u16,
  u32,
  u64,
  u8,
} from "@/lib/chain/codec/schema";

/** The operations' codes, `(module << 8) | index` (chain-tx `ops.rs`). */
export const AI_OP_CODES = {
  MODEL_REGISTER: 0x1001,
  MODEL_WITHDRAW: 0x1002,
  PROVIDER_REGISTER: 0x1004,
  PROVIDER_UPDATE: 0x1005,
  SERVING_GRANT: 0x1009,
  CHANNEL_OPEN: 0x1010,
  CHANNEL_CLAIM: 0x1012,
  CHANNEL_CLOSE_COOP: 0x1013,
} as const;

export type AiOpName = keyof typeof AI_OP_CODES;

/** The CE maxima step 1 holds each body to (`schema.rs`). */
export const AI_LIST_MAX = {
  /** A provider's contacts, each at most CONTACT_BYTES. */
  CONTACTS: 3,
  CONTACT_BYTES: 64,
  /** A serving grant's keys, and its proofs of at most PROOF_BYTES. */
  GRANT_KEYS: 60,
  GRANT_PROOFS: 24,
  PROOF_BYTES: 64,
  /** A secp256k1 signature, the most a signature field holds. */
  SIGNATURE: 65,
  /** A model entry's reference to its proved build, and its proof kinds. */
  AUDIT_REFS: 1,
  PROOF_KINDS: 4,
} as const;

// ------------------------------------------------- the model list (0x1001)

/** A model entry's reference to its proved build. Rule version 12 takes none. */
export const AUDIT_REF = struct("AuditRef", [
  ["intFilesRoot", bytes32],
  ["intSpecSha256", bytes32],
  ["intrefBuild", bytes32],
  ["commitScheme", u16],
  ["proverConfigRoot", bytes32],
  ["maxContext", u32],
  ["decodeModes", u8],
  ["proofKinds", list(u16, AI_LIST_MAX.PROOF_KINDS)],
]);

/** 0x1001: an entry for a model or an agent image, by its files and manifest. */
export const MODEL_REGISTER_BODY = struct("ModelRegisterBody", [
  ["kind", u8],
  ["inputs", u8],
  ["outputs", u16],
  ["filesCid", cidBytes],
  ["cidProfile", u8],
  ["filesRoot", bytes32],
  ["totalBytes", u64],
  ["licenseId", u16],
  ["licenseClass", u8],
  ["conditions", u32],
  ["engines", u16],
  ["manifestCid", cidBytes],
  ["manifestSha256", bytes32],
  ["baseModelId", bytes32],
  ["relation", u8],
  ["auditRef", list(AUDIT_REF, AI_LIST_MAX.AUDIT_REFS)],
]);

/** 0x1002: the entry's last registrant withdraws it. */
export const MODEL_WITHDRAW_BODY = struct("ModelWithdrawBody", [
  ["modelId", bytes32],
]);

// ------------------------------------------------ providers (0x1004, 0x1005)

const CONTACTS = list(bytes(AI_LIST_MAX.CONTACT_BYTES), AI_LIST_MAX.CONTACTS);

/** 0x1004: the signing wallet's provider record, with no serving key. */
export const PROVIDER_REGISTER_BODY = struct("ProviderRegisterBody", [
  ["offers", u8],
  ["classes", u8],
  ["docCid", cidBytes],
  ["docHash", bytes32],
  ["contact", CONTACTS],
]);

/** 0x1005: the record's fields replaced, with a pause or a resume. */
export const PROVIDER_UPDATE_BODY = struct("ProviderUpdateBody", [
  ["expectedVersion", u32],
  ["offers", u8],
  ["classes", u8],
  ["docCid", cidBytes],
  ["docHash", bytes32],
  ["pause", u8],
  ["contact", CONTACTS],
]);

// ------------------------------------------------- serving keys (0x1009)

const GRANT_KEYS = list(bytes32, AI_LIST_MAX.GRANT_KEYS);
const GRANT_PROOFS = list(
  bytes(AI_LIST_MAX.PROOF_BYTES),
  AI_LIST_MAX.GRANT_PROOFS
);

/**
 * 0x1009 case 1, the signed form: the provider wallet's signature over its
 * key list, which any account can post.
 */
export const SERVING_GRANT_POST_BODY = struct("ServingGrantPostBody", [
  ["account", address],
  ["authVersion", u64],
  ["keys", GRANT_KEYS],
  ["keyProofs", GRANT_PROOFS],
  ["keyCount", u8],
  ["postBefore", u64],
  ["anchorEpoch", u64],
  ["anchorMix", bytes32],
  ["signature", bytes(AI_LIST_MAX.SIGNATURE)],
]);

/**
 * 0x1009 case 2, the own form: the provider's wallet signs the transaction
 * itself. `postBeforeSeconds` is `postBefore` in whole seconds, so a wallet
 * shows the end as a date.
 */
export const SERVING_GRANT_OWN_BODY = struct("ServingGrantOwnBody", [
  ["account", address],
  ["authVersion", u64],
  ["keys", GRANT_KEYS],
  ["keyProofs", GRANT_PROOFS],
  ["keyCount", u8],
  ["postBefore", u64],
  ["postBeforeSeconds", u64],
]);

/** SERVING_GRANT's cases, the uint16 its CE body starts with. */
export const SERVING_GRANT_CASE = { POST: 1, OWN: 2 } as const;

// ------------------------------------------ paid channels (0x1010 to 0x1013)

/** 0x1010: a buyer locks an amount for one provider until an end date. */
export const CHANNEL_OPEN_BODY = struct("ChannelOpenBody", [
  ["provider", bytes32],
  ["amount", u128],
  ["expiresAt", u64],
  ["keyType", u8],
  ["key", bytes32],
]);

/** 0x1012: the provider claims the newest voucher of one channel. */
export const CHANNEL_CLAIM_BODY = struct("ChannelClaimBody", [
  ["channelId", bytes32],
  ["cumulative", u128],
  ["increase", u128],
  ["seq", u64],
  ["lastReceipt", bytes32],
  ["issuedAt", u64],
  ["signature", bytes(AI_LIST_MAX.SIGNATURE)],
]);

/** 0x1013: a channel closed at a total both sides signed. */
export const CHANNEL_CLOSE_COOP_BODY = struct("ChannelCloseCoopBody", [
  ["channelId", bytes32],
  ["finalPaid", u128],
  ["payerSig", bytes(AI_LIST_MAX.SIGNATURE)],
  ["providerSig", bytes(AI_LIST_MAX.SIGNATURE)],
  ["validUntil", u64],
]);

export type AuditRef = ValueOf<typeof AUDIT_REF>;
export type ModelRegisterBody = ValueOf<typeof MODEL_REGISTER_BODY>;
export type ModelWithdrawBody = ValueOf<typeof MODEL_WITHDRAW_BODY>;
export type ProviderRegisterBody = ValueOf<typeof PROVIDER_REGISTER_BODY>;
export type ProviderUpdateBody = ValueOf<typeof PROVIDER_UPDATE_BODY>;
export type ServingGrantPostBody = ValueOf<typeof SERVING_GRANT_POST_BODY>;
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

function aiOperation<const B extends StructType>(
  name: AiOpName,
  primaryType: string,
  body: B,
  variantCase: number | null = null
): AiOperation<B> {
  return {
    name,
    opType: AI_OP_CODES[name],
    opVersion: 1,
    primaryType,
    body,
    variantCase,
  };
}

export const MODEL_REGISTER = aiOperation(
  "MODEL_REGISTER",
  "ModelRegister",
  MODEL_REGISTER_BODY
);
export const MODEL_WITHDRAW = aiOperation(
  "MODEL_WITHDRAW",
  "ModelWithdraw",
  MODEL_WITHDRAW_BODY
);
export const PROVIDER_REGISTER = aiOperation(
  "PROVIDER_REGISTER",
  "ProviderRegister",
  PROVIDER_REGISTER_BODY
);
export const PROVIDER_UPDATE = aiOperation(
  "PROVIDER_UPDATE",
  "ProviderUpdate",
  PROVIDER_UPDATE_BODY
);
export const SERVING_GRANT_POST = aiOperation(
  "SERVING_GRANT",
  "ServingGrantPost",
  SERVING_GRANT_POST_BODY,
  SERVING_GRANT_CASE.POST
);
export const SERVING_GRANT_OWN = aiOperation(
  "SERVING_GRANT",
  "ServingGrantOwn",
  SERVING_GRANT_OWN_BODY,
  SERVING_GRANT_CASE.OWN
);
export const CHANNEL_OPEN = aiOperation(
  "CHANNEL_OPEN",
  "ChannelOpen",
  CHANNEL_OPEN_BODY
);
export const CHANNEL_CLAIM = aiOperation(
  "CHANNEL_CLAIM",
  "ChannelClaim",
  CHANNEL_CLAIM_BODY
);
export const CHANNEL_CLOSE_COOP = aiOperation(
  "CHANNEL_CLOSE_COOP",
  "ChannelCloseCoop",
  CHANNEL_CLOSE_COOP_BODY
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
export const MODEL_ENTRY_KIND = 0x1201;
export const CHANNEL_KIND = 0x1204;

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
