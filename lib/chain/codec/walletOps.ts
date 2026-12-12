/**
 * The bodies of a wallet's own rules and of the permissions an identity
 * gives a key, as the 6529 chain encodes them: field order, CE types and
 * list maxima copied from the validator's schema registry (chain-tx
 * `schema.rs`, `policy_fields`, `policy2_fields` and the 0x010b, 0x0140,
 * 0x0302 and 0x0303 rows) at the commit the Transactions page's signed
 * operations cite.
 *
 * - CAPABILITY_REVOKE (0x0303) and CAPABILITY_ACCEPT (0x0302): a grant by
 *   its id and the version the signer saw. The chain takes no cutoff, so
 *   `p2pSeqCutoff` is always absent (zero).
 * - WALLET_LOCK (0x0140): 1 locks the wallet, 2 unlocks it.
 * - POLICY_SET at opVersion 2 (0x0105): a wallet's rules, Policy version 2.
 * - RECOVERY_START at opVersion 2 (0x0106): new rules and who starts them.
 * - POLICY_CANCEL (0x010b): a kind of waiting change to stop.
 *
 * Nothing here is registered for signing: the screens that sign these name
 * them in the signing registry once it takes the wallet's operations.
 */
import type { LaterOpTypeName, OperationSchema, OpTypeName } from "./ops";
import { OpType } from "./ops";
import type { StructType, ValueOf } from "./schema";
import {
  bool,
  bytes,
  bytes32,
  list,
  optional,
  struct,
  u128,
  u16,
  u32,
  u64,
  u8,
} from "./schema";

/** The codes of the wallet's own operations (chain-tx `schema.rs`). */
export const WalletOpType = {
  POLICY_SET: 0x0105,
  RECOVERY_START: 0x0106,
  POLICY_CANCEL: 0x010b,
  WALLET_LOCK: 0x0140,
} as const;

export type WalletOpName = keyof typeof WalletOpType;

/**
 * One operation at one opVersion: `OperationSchema`, whose name may also be
 * one of the wallet's own operations.
 */
export interface WalletOperation<
  B extends StructType = StructType,
> extends Omit<OperationSchema<B>, "name"> {
  readonly name: OpTypeName | LaterOpTypeName | WalletOpName;
}

// ------------------------------------------------------------ permissions

/** 0x0303: end a grant the identity gave. */
export const CAPABILITY_REVOKE_BODY = struct("CapabilityRevokeBody", [
  ["grantId", bytes32],
  ["expectedVersion", u32],
  ["p2pSeqCutoff", optional(u64)],
]);

/** 0x0302: take, or turn down, a grant made to the signer. */
export const CAPABILITY_ACCEPT_BODY = struct("CapabilityAcceptBody", [
  ["grantId", bytes32],
  ["expectedVersion", u32],
  ["accept", bool],
]);

export const CAPABILITY_REVOKE: OperationSchema<typeof CAPABILITY_REVOKE_BODY> =
  {
    opType: OpType.CAPABILITY_REVOKE,
    opVersion: 1,
    name: "CAPABILITY_REVOKE",
    primaryType: "CapabilityRevoke",
    body: CAPABILITY_REVOKE_BODY,
  };

export const CAPABILITY_ACCEPT: OperationSchema<typeof CAPABILITY_ACCEPT_BODY> =
  {
    opType: OpType.CAPABILITY_ACCEPT,
    opVersion: 1,
    name: "CAPABILITY_ACCEPT",
    primaryType: "CapabilityAccept",
    body: CAPABILITY_ACCEPT_BODY,
  };

// ------------------------------------------------------------ a wallet's rules

/** WALLET_LOCK's actions (chain-tx `wallet_rules.rs`). */
export const LOCK_ACTION = { LOCK: 1, UNLOCK: 2 } as const;

/** 0x0140: lock or unlock a wallet with rules. */
export const WALLET_LOCK_BODY = struct("WalletLockBody", [["action", u8]]);

export const WALLET_LOCK: WalletOperation<typeof WALLET_LOCK_BODY> = {
  opType: WalletOpType.WALLET_LOCK,
  opVersion: 1,
  name: "WALLET_LOCK",
  primaryType: "WalletLock",
  body: WALLET_LOCK_BODY,
};

/** A rule's members, and its nodes (`MAX_POLICY_MEMBERS`, `MAX_POLICY_NODES`). */
export const POLICY_LIMITS = {
  MEMBERS: 16,
  NODES: 96,
  NODE_INPUTS: 16,
  NODE_ARG_BYTES: 64,
} as const;

/** A member of a wallet's rules: its kind and its id, an address word. */
export const POLICY_MEMBER = struct("PolicyMember", [
  ["kind", u8],
  ["id", bytes32],
]);

/**
 * One node of a class's rule: the class, the node's operation, the earlier
 * nodes of the same class it reads, and its argument (a member's index, or
 * how many inputs must hold).
 */
export const POLICY_NODE = struct("PolicyNode", [
  ["class", u8],
  ["op", u8],
  ["inputs", list(u8, POLICY_LIMITS.NODE_INPUTS)],
  ["arg", bytes(POLICY_LIMITS.NODE_ARG_BYTES)],
]);

/** Policy version 2's fields: 1.9's three, then the wallet's limits. */
export const POLICY_SET_2_BODY = struct("PolicySet2Body", [
  ["version", u8],
  ["members", list(POLICY_MEMBER, POLICY_LIMITS.MEMBERS)],
  ["nodes", list(POLICY_NODE, POLICY_LIMITS.NODES)],
  ["dailyLimit", u128],
  ["recoveryDelayDays", u16],
  ["soloStop", u8],
]);

export const POLICY_SET_2: WalletOperation<typeof POLICY_SET_2_BODY> = {
  opType: WalletOpType.POLICY_SET,
  opVersion: 2,
  name: "POLICY_SET",
  primaryType: "PolicySet2",
  body: POLICY_SET_2_BODY,
};

/**
 * 0x0106 at opVersion 2: start a recovery to new rules, by the members of
 * the rules in force who start it (`starters`, bit i for member i).
 */
export const RECOVERY_START_2_BODY = struct("RecoveryStart2Body", [
  ...POLICY_SET_2_BODY.fields,
  ["starters", u16],
]);

export const RECOVERY_START_2: WalletOperation<typeof RECOVERY_START_2_BODY> = {
  opType: WalletOpType.RECOVERY_START,
  opVersion: 2,
  name: "RECOVERY_START",
  primaryType: "RecoveryStart2",
  body: RECOVERY_START_2_BODY,
};

/**
 * POLICY_CANCEL's kinds (chain-tx `ops.rs`): a waiting change that loosens
 * the rules, a waiting recovery, a proposal, a change of control. A
 * wallet's own cancel takes the first two.
 */
export const CANCEL_KIND = {
  WEAKENING: 1,
  RECOVERY: 2,
  PROPOSAL: 3,
  CONTROL: 4,
} as const;

/** 0x010b: stop a waiting change; `proposalId` zero but for a proposal. */
export const POLICY_CANCEL_BODY = struct("PolicyCancelBody", [
  ["kind", u8],
  ["proposalId", bytes32],
]);

export const POLICY_CANCEL: WalletOperation<typeof POLICY_CANCEL_BODY> = {
  opType: WalletOpType.POLICY_CANCEL,
  opVersion: 1,
  name: "POLICY_CANCEL",
  primaryType: "PolicyCancel",
  body: POLICY_CANCEL_BODY,
};

export type CapabilityRevokeBody = ValueOf<typeof CAPABILITY_REVOKE_BODY>;
export type CapabilityAcceptBody = ValueOf<typeof CAPABILITY_ACCEPT_BODY>;
export type WalletLockBody = ValueOf<typeof WALLET_LOCK_BODY>;
export type PolicyMember = ValueOf<typeof POLICY_MEMBER>;
export type PolicyNode = ValueOf<typeof POLICY_NODE>;
export type PolicySet2Body = ValueOf<typeof POLICY_SET_2_BODY>;
export type RecoveryStart2Body = ValueOf<typeof RECOVERY_START_2_BODY>;
export type PolicyCancelBody = ValueOf<typeof POLICY_CANCEL_BODY>;

/**
 * The nonce lanes the 6529 validator app gives each of these
 * (wallet-api.js `LANES`): a lock and a recovery on the safety nonce lanes
 * 8 to 15, so a thief can't use up their numbers; a revoke on nonce lane 0
 * or a safety one; a stop on nonce lane 2, the solo stop's, or a safety
 * one; a wallet's rules on nonce lane 0. CAPABILITY_ACCEPT takes the
 * everyday ones.
 */
export const SAFETY_LANES: readonly number[] = [8, 9, 10, 11, 12, 13, 14, 15];

export const WALLET_OP_LANES = {
  CAPABILITY_REVOKE: [0, ...SAFETY_LANES],
  CAPABILITY_ACCEPT: [0, 1, 4, 5, 6, 7],
  WALLET_LOCK: SAFETY_LANES,
  POLICY_SET: [0],
  RECOVERY_START: SAFETY_LANES,
  POLICY_CANCEL: [2, ...SAFETY_LANES],
} as const satisfies Readonly<Record<string, readonly number[]>>;
