/**
 * P40 Phase 1 operation bodies: the seven this client writes first.
 *
 * Source: `design/phase1-operation-schemas.md` (P40, a proposal, updated
 * 2026-10-30): §3.2 operation codes, §5.1 shared structs, §6.1
 * IDENTITY_CREATE, §6.6 CAPABILITY_GRANT, §7.5 WAVE_CREATE, §8.4
 * SUBMISSION_CREATE, §8.6 VOTE_SET, §8.7 DECISION_CREATE (as P61 1.16 has it),
 * §9.1 RATING_SET. Field order, CE types and limits are copied from the
 * design and its generator `design/evidence/operation-vectors.py`.
 *
 * Every body is versioned: opVersion 1 uses `<Name>` / `<Name>Body`, and a
 * layout change is a new opVersion with a renamed type (P40 §3.7 rules 1-2).
 * The other envelope operations of P40 §3.2 are named in `OpType`; not all
 * of them have a schema here.
 *
 * PTDH_GRANT and PTDH_REVOKE (P65, proxy TDH) are copied from the
 * validator's schema registry, chain-tx `schema.rs`: field order, CE types
 * and list maxima. So are BALANCE_TRANSFER and PENDING_CLAIM (P61 1.10),
 * which the Transactions page's Send and Claim sign.
 *
 * So are the operations the Transactions page's other screens sign: an
 * identity's profile, handle, statements, wallets and merges, delegations
 * and their managers, a nonce skip, and a proxy TDH grant's end and
 * ratings. Those the chain added after Phase 1 have their codes in
 * `LaterOpType`.
 */
import type { StructType, ValueOf } from "./schema";
import {
  address,
  bool,
  bytes,
  bytes16,
  bytes32,
  cidBytes,
  i64,
  list,
  optional,
  set,
  string,
  struct,
  u128,
  u16,
  u32,
  u64,
  u8,
} from "./schema";

/** P40 §3.2: every Phase 1 operation code, `(module << 8) | index`. */
export const OpType = {
  IDENTITY_CREATE: 0x0101,
  PROFILE_REPLACE: 0x0102,
  HANDLE_CLAIM: 0x0103,
  ACCOUNT_CONTROL_CHANGE: 0x0104,
  NONCE_SKIP: 0x0201,
  CAPABILITY_GRANT: 0x0301,
  CAPABILITY_ACCEPT: 0x0302,
  CAPABILITY_REVOKE: 0x0303,
  GROUP_CREATE: 0x0401,
  GROUP_REPLACE: 0x0402,
  ROLE_GRANT: 0x0403,
  ROLE_REVOKE: 0x0404,
  WAVE_CREATE: 0x0501,
  WAVE_POLICY_REPLACE: 0x0502,
  WAVE_CLOSE: 0x0503,
  MODERATION_DECIDE: 0x0504,
  WAVE_PAUSE_SET: 0x0601,
  WAVE_PAUSE_REMOVE: 0x0602,
  DECISION_OPEN: 0x0603,
  SUBMISSION_CREATE: 0x0604,
  SUBMISSION_WITHDRAW: 0x0605,
  VOTE_SET: 0x0606,
  /** P61 "Submission edits", rule version 17: an entry's author edits it. */
  SUBMISSION_EDIT: 0x060c,
  DECISION_CREATE: 0x0610,
  DECISION_ARCHIVE: 0x0611,
  RATING_SET: 0x0701,
  /** P65 "Proxy TDH", rule version 10: an identity grants proxy TDH. */
  PTDH_GRANT: 0x0801,
  /** P65 "Proxy TDH": the grantor or a holder ends grants. */
  PTDH_REVOKE: 0x0802,
  BALANCE_TRANSFER: 0x0901,
  /** P61 1.10: an address claims the transfers held for it. */
  PENDING_CLAIM: 0x0903,
  FEE_SPONSOR_SET: 0x0a01,
  FEE_SPONSOR_REVOKE: 0x0a02,
  VALIDATOR_ENROLL: 0x0c01,
  VALIDATOR_CONFIGURE: 0x0c02,
  VALIDATOR_EXIT: 0x0c03,
  MISBEHAVIOR_SUBMIT: 0x0c04,
  PROTOCOL_UPGRADE_SCHEDULE: 0x0e01,
  PROTOCOL_UPGRADE_CANCEL: 0x0e02,
} as const;

export type OpTypeName = keyof typeof OpType;

/**
 * Codes of operations the chain added after Phase 1 (chain-tx `schema.rs`)
 * that this client encodes for the Transactions page. They are kept out of
 * `OpType`, whose codes a capability grant's list is checked against
 * (`rules.ts`): which of them a grant may list is for that check to add.
 */
export const LaterOpType = {
  /** Rule version 6: a wallet joins an identity. */
  IDENTITY_JOIN: 0x010f,
  /** Rule version 6: a wallet of an identity removes another. */
  IDENTITY_REMOVE: 0x0110,
  /** Rule version 10: a wallet leaves its identity. */
  IDENTITY_EXIT: 0x0112,
  /** Rule version 10: an identity merges another into itself. */
  IDENTITY_MERGE: 0x0113,
  /** Rule version 10: more of a merge's units. */
  IDENTITY_MERGE_STEP: 0x0114,
  /** P61 1.14, rule version 6: a delegation record, and its end. */
  DELEGATION_SET: 0x0120,
  DELEGATION_REVOKE: 0x0121,
  /** Rule version 10: a manager's records, and a delegate giving one up. */
  DELEGATION_MANAGER_SET: 0x0122,
  DELEGATION_MANAGER_REVOKE: 0x0123,
  DELEGATION_RENOUNCE: 0x0124,
  /** Rule version 10: an identity gives up its handle. */
  HANDLE_RELEASE: 0x0130,
  /** An identity's typed statements, by slot. */
  PROFILE_STATEMENT_SET: 0x0131,
  PROFILE_STATEMENT_REMOVE: 0x0132,
  /** P65 "Proxy TDH": a grant's last day, and a rating under a grant. */
  PTDH_END_SET: 0x0803,
  PTDH_RATE: 0x0804,
} as const;

export type LaterOpTypeName = keyof typeof LaterOpType;

/** P40 §3.3: the discussion right a KEY grant may list (never a transaction). */
export const DISCUSS_PSEUDO_OP = 0x05f0;

// ---------------------------------------------------------------- P40 §5.1

export const GROUP_REF = struct("GroupRef", [
  ["groupId", bytes32],
  ["version", u32],
]);

export const SCOPE = struct("Scope", [
  ["objectKind", u16],
  ["objectId", bytes32],
]);

export const BUDGET_LIMIT = struct("BudgetLimit", [
  ["kind", u8],
  ["assetId", bytes32],
  ["limit", u128],
]);

/**
 * P61 1.16 (rule version 7): P40 §8.7's 21 fields, two renamed (firstResult,
 * winnersPerResult), and four more: ballots, threshold, holdMs, maxWinners.
 * No rule version accepted DECISION_CREATE before, so they join opVersion 1.
 */
export const DECISION_CONFIG = struct("DecisionConfig", [
  ["kind", u8],
  ["creditSource", u8],
  ["creditParam", bytes32],
  ["creditor", optional(bytes32)],
  ["creditScope", u8],
  ["creditMode", u8],
  ["minVote", i64],
  ["maxVote", i64],
  ["perEntryCap", u64],
  ["participationStart", u64],
  ["participationEnd", u64],
  ["votingStart", u64],
  ["votingEnd", u64],
  ["firstResult", u64],
  ["gaps", list(u64, 16)],
  ["rolling", bool],
  ["scheduleEnd", u64],
  ["timeLock", u64],
  ["winnersPerResult", u8],
  ["maxEntriesPerAuthor", u8],
  ["outcomeTemplateHash", bytes32],
  ["ballots", u8],
  ["threshold", i64],
  ["holdMs", u64],
  ["maxWinners", u32],
]);

// ------------------------------------------------------------- the bodies

/** P40 §6.1, opVersion 1. */
export const IDENTITY_CREATE_BODY = struct("IdentityCreateBody", [
  ["legacyId", optional(bytes16)],
  ["handle", string(15)],
  ["profileDocCid", cidBytes],
]);

/** P40 §6.6, opVersion 1. */
export const CAPABILITY_GRANT_BODY = struct("CapabilityGrantBody", [
  ["granteeKind", u8],
  ["grantee", bytes32],
  ["granteeKeyType", u8],
  ["granteePublicKey", bytes(128)],
  ["ops", set(u16, 32)],
  ["flags", u16],
  ["scopes", set(SCOPE, 8)],
  ["budgets", set(BUDGET_LIMIT, 4)],
  ["notBefore", u64],
  ["expiresAt", u64],
  ["acceptMode", u8],
]);

/** P40 §7.5, opVersion 1 (D143: a wave is a chat hub). */
export const WAVE_CREATE_BODY = struct("WaveCreateBody", [
  ["waveType", u8],
  ["controller", optional(bytes32)],
  ["readGroup", GROUP_REF],
  ["postGroup", GROUP_REF],
  ["adminGroup", GROUP_REF],
  ["metadataCid", cidBytes],
]);

/** P40 §8.4, opVersion 1. */
export const SUBMISSION_CREATE_BODY = struct("SubmissionCreateBody", [
  ["competitionId", bytes32],
  ["expectedConfigVersion", u32],
  ["manifestHash", bytes32],
  ["contentCid", cidBytes],
]);

/**
 * P61 "Submission edits: rule version 17", opVersion 1: fields 1 and 2 are
 * SUBMISSION_WITHDRAW's, 3 and 4 SUBMISSION_CREATE's.
 */
export const SUBMISSION_EDIT_BODY = struct("SubmissionEditBody", [
  ["entryId", bytes32],
  ["expectedVersion", u32],
  ["manifestHash", bytes32],
  ["contentCid", cidBytes],
]);

/** P40 §8.6, opVersion 1. */
export const VOTE_SET_BODY = struct("VoteSetBody", [
  ["competitionId", bytes32],
  ["expectedConfigVersion", u32],
  ["entryId", bytes32],
  ["amount", i64],
  ["priorVoteVersion", u64],
  ["budgetScope", u8],
]);

/** P40 §8.7 with P61 1.16's DecisionConfig, opVersion 1. */
export const DECISION_CREATE_BODY = struct("DecisionCreateBody", [
  ["waveId", bytes32],
  ["expectedVersion", u32],
  ["submitGroup", GROUP_REF],
  ["voteGroup", GROUP_REF],
  ["metadataCid", cidBytes],
  ["decision", DECISION_CONFIG],
]);

/** P40 §9.1, opVersion 1. */
export const RATING_SET_BODY = struct("RatingSetBody", [
  ["matter", u8],
  ["targetKind", u8],
  ["target", bytes32],
  ["category", bytes32],
  ["categoryName", string(100)],
  ["value", i64],
  ["priorVersion", u64],
]);

// ------------------------------------------------------- P65 proxy TDH

/**
 * The CE maxima of proxy TDH's lists (chain-tx `ptdh_ops.rs`): each scope
 * list holds at most maxScopeItems' highest value, the grantees and amounts
 * maxGranteesPerTx's, the grant ids maxRevokesPerTx's. The rule set's own
 * limits, which step 6 checks, are `PTDH_PARAMS` in `rules.ts`.
 */
export const PTDH_LIST_MAX = {
  SCOPE_LIST: 8,
  GRANTEES: 128,
  REVOKES: 16,
} as const;

/** GrantScope.flags. UNLIMITED stands alone; bits 5 to 7 are reserved. */
export const GRANT_SCOPE_FLAG = {
  UNLIMITED: 1,
  NIC: 1 << 1,
  REP: 1 << 2,
  DECISIONS: 1 << 3,
  WAVE_REP: 1 << 4,
} as const;

/** PtdhGrantee.kind: an identity, or a wallet as its address word. */
export const PTDH_GRANTEE_KIND = { IDENTITY: 1, WALLET: 2 } as const;

/**
 * What a grant covers (P65 section 2). Each list is a CE `list`, not a
 * `set`: step 6, not the decoder, refuses an item out of order.
 */
export const GRANT_SCOPE = struct("GrantScope", [
  ["flags", u8],
  ["categories", list(bytes32, PTDH_LIST_MAX.SCOPE_LIST)],
  ["repWaves", list(bytes32, PTDH_LIST_MAX.SCOPE_LIST)],
  ["waves", list(bytes32, PTDH_LIST_MAX.SCOPE_LIST)],
  ["decisions", list(bytes32, PTDH_LIST_MAX.SCOPE_LIST)],
]);

export const PTDH_GRANTEE = struct("PtdhGrantee", [
  ["kind", u8],
  ["id", bytes32],
]);

/**
 * P65 section 10, opVersion 1: one grant per grantee, each of the one
 * shared amount or of its own.
 */
export const PTDH_GRANT_BODY = struct("PtdhGrantBody", [
  ["scope", GRANT_SCOPE],
  ["endDay", u32],
  ["grantees", list(PTDH_GRANTEE, PTDH_LIST_MAX.GRANTEES)],
  ["amounts", list(u64, PTDH_LIST_MAX.GRANTEES)],
]);

/** P65 section 10, opVersion 1. */
export const PTDH_REVOKE_BODY = struct("PtdhRevokeBody", [
  ["grantIds", list(bytes32, PTDH_LIST_MAX.REVOKES)],
]);

// ------------------------------------------------------ P61 1.10 money

/** BalanceTransfer.recipientKind: an identity, or an address word. */
export const RECIPIENT_KIND = { PRINCIPAL: 1, ADDRESS: 2 } as const;

/** The most transfers one PENDING_CLAIM takes: its set's CE maximum. */
export const PENDING_CLAIM_MAX = 16;

/** P61 1.10, opVersion 1: chain-tx `schema.rs` 0x0901. */
export const BALANCE_TRANSFER_BODY = struct("BalanceTransferBody", [
  ["assetId", bytes32],
  ["amount", u128],
  ["recipientKind", u8],
  ["recipient", bytes32],
  ["memo", optional(bytes32)],
]);

/**
 * P61 1.10, opVersion 1: chain-tx `schema.rs` 0x0903. A CE `set`, so the
 * ids are ascending and none repeats.
 */
export const PENDING_CLAIM_BODY = struct("PendingClaimBody", [
  ["pendingIds", set(bytes32, PENDING_CLAIM_MAX)],
]);

// ------------------------------- identities, handles, delegations, nonces
// Each at opVersion 1, as chain-tx `schema.rs` lists it under its code.

/** 0x0102: an identity's profile document replaced. */
export const PROFILE_REPLACE_BODY = struct("ProfileReplaceBody", [
  ["expectedVersion", u32],
  ["docCid", cidBytes],
]);

/** 0x0103: an identity takes a handle, naming the one it has now. */
export const HANDLE_CLAIM_BODY = struct("HandleClaimBody", [
  ["handle", string(15)],
  ["expectedCurrent", string(15)],
]);

/** 0x0130: an identity gives up its handle. */
export const HANDLE_RELEASE_BODY = struct("HandleReleaseBody", [
  ["expectedCurrent", string(15)],
]);

/** 0x0131: a slot's typed statement, by its content's hash. */
export const PROFILE_STATEMENT_SET_BODY = struct("ProfileStatementSetBody", [
  ["slot", u8],
  ["expectedVersion", u32],
  ["type", u16],
  ["contentHash", bytes32],
]);

/** 0x0132: a slot's statement removed. */
export const PROFILE_STATEMENT_REMOVE_BODY = struct(
  "ProfileStatementRemoveBody",
  [
    ["slot", u8],
    ["expectedVersion", u32],
  ]
);

/** 0x010F: a wallet joins the identity. */
export const IDENTITY_JOIN_BODY = struct("IdentityJoinBody", [
  ["wallet", address],
]);

/** 0x0110: a wallet of the identity removes another. */
export const IDENTITY_REMOVE_BODY = struct("IdentityRemoveBody", [
  ["wallet", address],
]);

/** 0x0112: a wallet leaves the identity `from`. */
export const IDENTITY_EXIT_BODY = struct("IdentityExitBody", [
  ["from", bytes32],
]);

/** 0x0113: the identity `from` merged into the signing identity. */
export const IDENTITY_MERGE_BODY = struct("IdentityMergeBody", [
  ["from", bytes32],
  ["keepHandle", u8],
  ["maxUnits", u16],
]);

/** 0x0114: up to `maxUnits` more of a merge into `into`. */
export const IDENTITY_MERGE_STEP_BODY = struct("IdentityMergeStepBody", [
  ["into", bytes32],
  ["maxUnits", u16],
]);

/** 0x0120: a delegation record of the signer's. */
export const DELEGATION_SET_BODY = struct("DelegationSetBody", [
  ["collection", address],
  ["delegate", address],
  ["useCase", u16],
  ["allTokens", u8],
  ["tokenId", bytes32],
  ["expiry", u64],
]);

/** 0x0121: a delegation record ended, by its key. */
export const DELEGATION_REVOKE_BODY = struct("DelegationRevokeBody", [
  ["scope", u8],
  ["holder", bytes32],
  ["collection", address],
  ["delegate", address],
  ["useCase", u16],
  ["allTokens", u8],
  ["tokenId", bytes32],
]);

/** 0x0122: a manager's delegation record for its holder. */
export const DELEGATION_MANAGER_SET_BODY = struct("DelegationManagerSetBody", [
  ["scope", u8],
  ["holder", bytes32],
  ["collection", address],
  ["delegate", address],
  ["useCase", u16],
  ["allTokens", u8],
  ["tokenId", bytes32],
  ["expiry", u64],
]);

/** 0x0123: a manager ends a record, by its key. */
export const DELEGATION_MANAGER_REVOKE_BODY = struct(
  "DelegationManagerRevokeBody",
  [
    ["scope", u8],
    ["holder", bytes32],
    ["collection", address],
    ["delegate", address],
    ["useCase", u16],
    ["allTokens", u8],
    ["tokenId", bytes32],
  ]
);

/** 0x0124: a delegate gives up a record that names it, by its key. */
export const DELEGATION_RENOUNCE_BODY = struct("DelegationRenounceBody", [
  ["scope", u8],
  ["holder", bytes32],
  ["collection", address],
  ["delegate", address],
  ["useCase", u16],
  ["allTokens", u8],
  ["tokenId", bytes32],
]);

/** 0x0201: a key's next number in a lane moved past a gap. */
export const NONCE_SKIP_BODY = struct("NonceSkipBody", [
  ["keyId", bytes32],
  ["lane", u32],
  ["newNext", u64],
]);

/** 0x0803: a proxy TDH grant's last day. */
export const PTDH_END_SET_BODY = struct("PtdhEndSetBody", [
  ["grantId", bytes32],
  ["endDay", u32],
]);

/** 0x0804: RATING_SET's seven fields, then the grant it rates under. */
export const PTDH_RATE_BODY = struct("PtdhRateBody", [
  ["matter", u8],
  ["targetKind", u8],
  ["target", bytes32],
  ["category", bytes32],
  ["categoryName", string(100)],
  ["value", i64],
  ["priorVersion", u64],
  ["grantId", bytes32],
]);

export type GroupRef = ValueOf<typeof GROUP_REF>;
export type Scope = ValueOf<typeof SCOPE>;
export type BudgetLimit = ValueOf<typeof BUDGET_LIMIT>;
export type DecisionConfig = ValueOf<typeof DECISION_CONFIG>;
export type IdentityCreateBody = ValueOf<typeof IDENTITY_CREATE_BODY>;
export type CapabilityGrantBody = ValueOf<typeof CAPABILITY_GRANT_BODY>;
export type WaveCreateBody = ValueOf<typeof WAVE_CREATE_BODY>;
export type SubmissionCreateBody = ValueOf<typeof SUBMISSION_CREATE_BODY>;
export type SubmissionEditBody = ValueOf<typeof SUBMISSION_EDIT_BODY>;
export type VoteSetBody = ValueOf<typeof VOTE_SET_BODY>;
export type DecisionCreateBody = ValueOf<typeof DECISION_CREATE_BODY>;
export type RatingSetBody = ValueOf<typeof RATING_SET_BODY>;
export type GrantScope = ValueOf<typeof GRANT_SCOPE>;
export type PtdhGrantee = ValueOf<typeof PTDH_GRANTEE>;
export type PtdhGrantBody = ValueOf<typeof PTDH_GRANT_BODY>;
export type PtdhRevokeBody = ValueOf<typeof PTDH_REVOKE_BODY>;
export type BalanceTransferBody = ValueOf<typeof BALANCE_TRANSFER_BODY>;
export type PendingClaimBody = ValueOf<typeof PENDING_CLAIM_BODY>;

/** One envelope operation at one opVersion. */
export interface OperationSchema<B extends StructType = StructType> {
  readonly opType: number;
  readonly opVersion: number;
  /** Its registry name: OpType's, LaterOpType's or a family file's. */
  readonly name: string;
  /** EIP-712 primary type, `<Name>(TxHeader header,<Name>Body body)`. */
  readonly primaryType: string;
  readonly body: B;
  /**
   * A variant body's case (SERVING_GRANT's, chain-tx envelope.rs): the
   * bytes carry it as a uint16 between the opVersion and the body, which is
   * the case's own struct under the case's own primary type. Absent for an
   * operation with one body.
   */
  readonly variantCase?: number;
}

const ALL_OP_TYPES = { ...OpType, ...LaterOpType };

function operation<const B extends StructType>(
  name: OpTypeName | LaterOpTypeName,
  primaryType: string,
  body: B
): OperationSchema<B> {
  return { opType: ALL_OP_TYPES[name], opVersion: 1, name, primaryType, body };
}

/**
 * A family operation's version (1 unless given) and, for one case of a
 * variant body, its case.
 */
export interface FamilyForm {
  readonly opVersion?: number;
  readonly variantCase?: number;
}

/**
 * An operation a family file declares (./families), with the code and
 * version the chain's schema registry gives it (`form.opVersion`, 1 unless
 * given), so a family adds its operations in its own file and leaves the
 * tables here as they are. The version is written into the transaction's
 * bytes, and so is `form.variantCase`, given for one case of a variant
 * body.
 */
export function familyOperation<const B extends StructType>(
  name: string,
  opType: number,
  primaryType: string,
  body: B,
  { opVersion = 1, variantCase }: FamilyForm = {}
): OperationSchema<B> {
  return {
    opType,
    opVersion,
    name,
    primaryType,
    body,
    ...(variantCase === undefined ? {} : { variantCase }),
  };
}

export const IDENTITY_CREATE = operation(
  "IDENTITY_CREATE",
  "IdentityCreate",
  IDENTITY_CREATE_BODY
);
export const CAPABILITY_GRANT = operation(
  "CAPABILITY_GRANT",
  "CapabilityGrant",
  CAPABILITY_GRANT_BODY
);
export const WAVE_CREATE = operation(
  "WAVE_CREATE",
  "WaveCreate",
  WAVE_CREATE_BODY
);
export const SUBMISSION_CREATE = operation(
  "SUBMISSION_CREATE",
  "SubmissionCreate",
  SUBMISSION_CREATE_BODY
);
export const SUBMISSION_EDIT = operation(
  "SUBMISSION_EDIT",
  "SubmissionEdit",
  SUBMISSION_EDIT_BODY
);
export const VOTE_SET = operation("VOTE_SET", "VoteSet", VOTE_SET_BODY);
export const DECISION_CREATE = operation(
  "DECISION_CREATE",
  "DecisionCreate",
  DECISION_CREATE_BODY
);
export const RATING_SET = operation("RATING_SET", "RatingSet", RATING_SET_BODY);
export const PTDH_GRANT = operation("PTDH_GRANT", "PtdhGrant", PTDH_GRANT_BODY);
export const PTDH_REVOKE = operation(
  "PTDH_REVOKE",
  "PtdhRevoke",
  PTDH_REVOKE_BODY
);
export const BALANCE_TRANSFER = operation(
  "BALANCE_TRANSFER",
  "BalanceTransfer",
  BALANCE_TRANSFER_BODY
);
export const PENDING_CLAIM = operation(
  "PENDING_CLAIM",
  "PendingClaim",
  PENDING_CLAIM_BODY
);

// The Transactions page's other screens. These are encoded for the page's
// own copy of a draft (lib/chain-transactions/ownDraft.ts) and aren't in
// OPERATIONS: the codec has no body rules for them, so it doesn't decode them.
export const PROFILE_REPLACE = operation(
  "PROFILE_REPLACE",
  "ProfileReplace",
  PROFILE_REPLACE_BODY
);
export const HANDLE_CLAIM = operation(
  "HANDLE_CLAIM",
  "HandleClaim",
  HANDLE_CLAIM_BODY
);
export const HANDLE_RELEASE = operation(
  "HANDLE_RELEASE",
  "HandleRelease",
  HANDLE_RELEASE_BODY
);
export const PROFILE_STATEMENT_SET = operation(
  "PROFILE_STATEMENT_SET",
  "ProfileStatementSet",
  PROFILE_STATEMENT_SET_BODY
);
export const PROFILE_STATEMENT_REMOVE = operation(
  "PROFILE_STATEMENT_REMOVE",
  "ProfileStatementRemove",
  PROFILE_STATEMENT_REMOVE_BODY
);
export const IDENTITY_JOIN = operation(
  "IDENTITY_JOIN",
  "IdentityJoin",
  IDENTITY_JOIN_BODY
);
export const IDENTITY_REMOVE = operation(
  "IDENTITY_REMOVE",
  "IdentityRemove",
  IDENTITY_REMOVE_BODY
);
export const IDENTITY_EXIT = operation(
  "IDENTITY_EXIT",
  "IdentityExit",
  IDENTITY_EXIT_BODY
);
export const IDENTITY_MERGE = operation(
  "IDENTITY_MERGE",
  "IdentityMerge",
  IDENTITY_MERGE_BODY
);
export const IDENTITY_MERGE_STEP = operation(
  "IDENTITY_MERGE_STEP",
  "IdentityMergeStep",
  IDENTITY_MERGE_STEP_BODY
);
export const DELEGATION_SET = operation(
  "DELEGATION_SET",
  "DelegationSet",
  DELEGATION_SET_BODY
);
export const DELEGATION_REVOKE = operation(
  "DELEGATION_REVOKE",
  "DelegationRevoke",
  DELEGATION_REVOKE_BODY
);
export const DELEGATION_MANAGER_SET = operation(
  "DELEGATION_MANAGER_SET",
  "DelegationManagerSet",
  DELEGATION_MANAGER_SET_BODY
);
export const DELEGATION_MANAGER_REVOKE = operation(
  "DELEGATION_MANAGER_REVOKE",
  "DelegationManagerRevoke",
  DELEGATION_MANAGER_REVOKE_BODY
);
export const DELEGATION_RENOUNCE = operation(
  "DELEGATION_RENOUNCE",
  "DelegationRenounce",
  DELEGATION_RENOUNCE_BODY
);
export const NONCE_SKIP = operation("NONCE_SKIP", "NonceSkip", NONCE_SKIP_BODY);
export const PTDH_END_SET = operation(
  "PTDH_END_SET",
  "PtdhEndSet",
  PTDH_END_SET_BODY
);
export const PTDH_RATE = operation("PTDH_RATE", "PtdhRate", PTDH_RATE_BODY);

/** The operations this client can encode and decode, by (opType, opVersion). */
export const OPERATIONS: readonly OperationSchema[] = [
  IDENTITY_CREATE,
  CAPABILITY_GRANT,
  WAVE_CREATE,
  SUBMISSION_CREATE,
  SUBMISSION_EDIT,
  VOTE_SET,
  DECISION_CREATE,
  RATING_SET,
  PTDH_GRANT,
  PTDH_REVOKE,
  BALANCE_TRANSFER,
  PENDING_CLAIM,
];

export function findOperation(
  opType: number,
  opVersion: number
): OperationSchema | null {
  return (
    OPERATIONS.find(
      (op) => op.opType === opType && op.opVersion === opVersion
    ) ?? null
  );
}

const OP_TYPE_CODES: ReadonlySet<number> = new Set(Object.values(OpType));

export function isKnownOpType(opType: number): boolean {
  return OP_TYPE_CODES.has(opType);
}
