import { familyOperation } from "../ops";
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
} from "../schema";
import type { OpFamily, PinnedField } from "./types";

/**
 * AI: champions, models, providers, channels and serving.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/ai.ts.
 *
 * SERVING_GRANT's two cases are added as two entries, SERVING_GRANT_POST
 * and SERVING_GRANT_OWN, each with its `variantCase` (types.ts
 * `FamilyOp`).
 *
 * Module 0x10 at opVersion 1, each signed by a wallet for itself, on the
 * everyday lanes. Field order, CE types and list maxima are chain-tx
 * `schema.rs`'s at the 6529 validator's release 0.31.12 (`ai_models.rs`,
 * `ai_ops.rs`, `ai_channels.rs`). The pinned fields are GET /v1/ops's at
 * rule version 16; AuditRef's are `schema.rs`'s. The champions and the
 * store root are not added: no screen signs them yet.
 */

/** Step 1's CE maxima for these bodies (`schema.rs`). */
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

const MAX = AI_LIST_MAX;

/** A model entry's reference to its proved build. */
const AUDIT_REF = struct("AuditRef", [
  ["intFilesRoot", bytes32],
  ["intSpecSha256", bytes32],
  ["intrefBuild", bytes32],
  ["commitScheme", u16],
  ["proverConfigRoot", bytes32],
  ["maxContext", u32],
  ["decodeModes", u8],
  ["proofKinds", list(u16, MAX.PROOF_KINDS)],
]);

const CONTACTS = list(bytes(MAX.CONTACT_BYTES), MAX.CONTACTS);
const GRANT_KEYS = list(bytes32, MAX.GRANT_KEYS);
const GRANT_PROOFS = list(bytes(MAX.PROOF_BYTES), MAX.GRANT_PROOFS);
const SIGNATURE = bytes(MAX.SIGNATURE);

/** 0x1001: an entry for a model or an agent image, by its files and manifest. */
export const MODEL_REGISTER = familyOperation(
  "MODEL_REGISTER",
  0x1001,
  "ModelRegister",
  struct("ModelRegisterBody", [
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
    ["auditRef", list(AUDIT_REF, MAX.AUDIT_REFS)],
  ])
);

/** 0x1002: the entry's last registrant withdraws it. */
export const MODEL_WITHDRAW = familyOperation(
  "MODEL_WITHDRAW",
  0x1002,
  "ModelWithdraw",
  struct("ModelWithdrawBody", [["modelId", bytes32]])
);

/** 0x1004: the signing wallet's provider record, with no serving key. */
export const PROVIDER_REGISTER = familyOperation(
  "PROVIDER_REGISTER",
  0x1004,
  "ProviderRegister",
  struct("ProviderRegisterBody", [
    ["offers", u8],
    ["classes", u8],
    ["docCid", cidBytes],
    ["docHash", bytes32],
    ["contact", CONTACTS],
  ])
);

/** 0x1005: the record's fields replaced, with a pause or a resume. */
export const PROVIDER_UPDATE = familyOperation(
  "PROVIDER_UPDATE",
  0x1005,
  "ProviderUpdate",
  struct("ProviderUpdateBody", [
    ["expectedVersion", u32],
    ["offers", u8],
    ["classes", u8],
    ["docCid", cidBytes],
    ["docHash", bytes32],
    ["pause", u8],
    ["contact", CONTACTS],
  ])
);

/**
 * 0x1009 case 1, the signed form: the provider wallet's signature over its
 * key list, which any account can post.
 */
export const SERVING_GRANT_POST = familyOperation(
  "SERVING_GRANT",
  0x1009,
  "ServingGrantPost",
  struct("ServingGrantPostBody", [
    ["account", address],
    ["authVersion", u64],
    ["keys", GRANT_KEYS],
    ["keyProofs", GRANT_PROOFS],
    ["keyCount", u8],
    ["postBefore", u64],
    ["anchorEpoch", u64],
    ["anchorMix", bytes32],
    ["signature", SIGNATURE],
  ]),
  { variantCase: 1 }
);

/**
 * 0x1009 case 2, the own form: the provider's wallet signs the transaction
 * itself. `postBeforeSeconds` is `postBefore` in whole seconds, so a wallet
 * shows the end as a date.
 */
export const SERVING_GRANT_OWN = familyOperation(
  "SERVING_GRANT",
  0x1009,
  "ServingGrantOwn",
  struct("ServingGrantOwnBody", [
    ["account", address],
    ["authVersion", u64],
    ["keys", GRANT_KEYS],
    ["keyProofs", GRANT_PROOFS],
    ["keyCount", u8],
    ["postBefore", u64],
    ["postBeforeSeconds", u64],
  ]),
  { variantCase: 2 }
);

/** 0x1010: a buyer locks an amount for one provider until an end date. */
export const CHANNEL_OPEN = familyOperation(
  "CHANNEL_OPEN",
  0x1010,
  "ChannelOpen",
  struct("ChannelOpenBody", [
    ["provider", bytes32],
    ["amount", u128],
    ["expiresAt", u64],
    ["keyType", u8],
    ["key", bytes32],
  ])
);

/** 0x1012: the provider claims the newest voucher of one channel. */
export const CHANNEL_CLAIM = familyOperation(
  "CHANNEL_CLAIM",
  0x1012,
  "ChannelClaim",
  struct("ChannelClaimBody", [
    ["channelId", bytes32],
    ["cumulative", u128],
    ["increase", u128],
    ["seq", u64],
    ["lastReceipt", bytes32],
    ["issuedAt", u64],
    ["signature", SIGNATURE],
  ])
);

/** 0x1013: a channel closed at a total both sides signed. */
export const CHANNEL_CLOSE_COOP = familyOperation(
  "CHANNEL_CLOSE_COOP",
  0x1013,
  "ChannelCloseCoop",
  struct("ChannelCloseCoopBody", [
    ["channelId", bytes32],
    ["finalPaid", u128],
    ["payerSig", SIGNATURE],
    ["providerSig", SIGNATURE],
    ["validUntil", u64],
  ])
);

const PROVIDER_PINS = [
  ["offers", "uint8"],
  ["classes", "uint8"],
  ["docCid", "bytes"],
  ["docHash", "bytes32"],
] as const satisfies readonly PinnedField[];

const GRANT_PINS = [
  ["account", "address"],
  ["authVersion", "uint64"],
  ["keys", "bytes32[]"],
  ["keyProofs", "bytes[]"],
  ["keyCount", "uint8"],
  ["postBefore", "uint64"],
] as const satisfies readonly PinnedField[];

export const AI_FAMILY = {
  ops: {
    MODEL_REGISTER: {
      codec: MODEL_REGISTER,
      pinned: [
        ["kind", "uint8"],
        ["inputs", "uint8"],
        ["outputs", "uint16"],
        ["filesCid", "bytes"],
        ["cidProfile", "uint8"],
        ["filesRoot", "bytes32"],
        ["totalBytes", "uint64"],
        ["licenseId", "uint16"],
        ["licenseClass", "uint8"],
        ["conditions", "uint32"],
        ["engines", "uint16"],
        ["manifestCid", "bytes"],
        ["manifestSha256", "bytes32"],
        ["baseModelId", "bytes32"],
        ["relation", "uint8"],
        ["auditRef", "AuditRef[]"],
      ],
    },
    MODEL_WITHDRAW: {
      codec: MODEL_WITHDRAW,
      pinned: [["modelId", "bytes32"]],
    },
    PROVIDER_REGISTER: {
      codec: PROVIDER_REGISTER,
      pinned: [...PROVIDER_PINS, ["contact", "bytes[]"]],
    },
    PROVIDER_UPDATE: {
      codec: PROVIDER_UPDATE,
      pinned: [
        ["expectedVersion", "uint32"],
        ...PROVIDER_PINS,
        ["pause", "uint8"],
        ["contact", "bytes[]"],
      ],
    },
    SERVING_GRANT_POST: {
      codec: SERVING_GRANT_POST,
      pinned: [
        ...GRANT_PINS,
        ["anchorEpoch", "uint64"],
        ["anchorMix", "bytes32"],
        ["signature", "bytes"],
      ],
    },
    SERVING_GRANT_OWN: {
      codec: SERVING_GRANT_OWN,
      pinned: [...GRANT_PINS, ["postBeforeSeconds", "uint64"]],
    },
    CHANNEL_OPEN: {
      codec: CHANNEL_OPEN,
      pinned: [
        ["provider", "bytes32"],
        ["amount", "uint128"],
        ["expiresAt", "uint64"],
        ["keyType", "uint8"],
        ["key", "bytes32"],
      ],
    },
    CHANNEL_CLAIM: {
      codec: CHANNEL_CLAIM,
      pinned: [
        ["channelId", "bytes32"],
        ["cumulative", "uint128"],
        ["increase", "uint128"],
        ["seq", "uint64"],
        ["lastReceipt", "bytes32"],
        ["issuedAt", "uint64"],
        ["signature", "bytes"],
      ],
    },
    CHANNEL_CLOSE_COOP: {
      codec: CHANNEL_CLOSE_COOP,
      pinned: [
        ["channelId", "bytes32"],
        ["finalPaid", "uint128"],
        ["payerSig", "bytes"],
        ["providerSig", "bytes"],
        ["validUntil", "uint64"],
      ],
    },
  },
  nested: {
    AuditRef: [
      ["intFilesRoot", "bytes32"],
      ["intSpecSha256", "bytes32"],
      ["intrefBuild", "bytes32"],
      ["commitScheme", "uint16"],
      ["proverConfigRoot", "bytes32"],
      ["maxContext", "uint32"],
      ["decodeModes", "uint8"],
      ["proofKinds", "uint16[]"],
    ],
  },
} as const satisfies OpFamily;
