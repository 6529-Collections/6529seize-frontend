/**
 * The bodies of a shared wallet's operations, as the 6529 chain encodes
 * them: field order, CE types and list maxima copied from the validator's
 * schema registry (chain-tx `schema.rs`, `policy_fields`, the 0x0105,
 * 0x0106, 0x0108, 0x0109, 0x010a and 0x010c rows, and `proposal_actions`)
 * at the commit the Transactions page's signed operations cite.
 *
 * - SHARED_CREATE (0x010a): a new shared wallet and its rules, Policy
 *   version 1.
 * - POLICY_SET and RECOVERY_START at opVersion 1 (0x0105, 0x0106): a
 *   shared wallet's new rules, signed by its members directly, or carried
 *   in a proposal.
 * - PROPOSAL_CREATE at opVersion 2 (0x0108): a proposal of one action
 *   for a shared wallet's members to approve. Its body has one form per
 *   action, chosen by the action's opType and opVersion (`PROPOSAL_PAIRS`).
 * - PROPOSAL_APPROVE at opVersion 3 (0x0109): a member's own answer to a
 *   proposal, repeating its terms, in the same forms.
 * - PROPOSAL_EXECUTE at opVersion 3 (0x010c): carry out a proposal the
 *   rules now take.
 *
 * Nothing here is registered for signing: the screens that sign these name
 * them in the signing registry once it takes a shared wallet's operations.
 */
import type { OperationSchema } from "./ops";
import { BALANCE_TRANSFER_BODY } from "./ops";
import type { StructType, ValueOf } from "./schema";
import { bytes32, list, struct, u16, u32, u64, u8 } from "./schema";
import {
  POLICY_CANCEL_BODY,
  POLICY_LIMITS,
  POLICY_MEMBER,
  POLICY_NODE,
} from "./walletOps";

/** The codes of a shared wallet's operations (chain-tx `schema.rs`). */
export const SharedOpType = {
  POLICY_SET: 0x0105,
  RECOVERY_START: 0x0106,
  PROPOSAL_CREATE: 0x0108,
  PROPOSAL_APPROVE: 0x0109,
  SHARED_CREATE: 0x010a,
  POLICY_CANCEL: 0x010b,
  PROPOSAL_EXECUTE: 0x010c,
} as const;

export type SharedOpName = keyof typeof SharedOpType;

/** One operation at one opVersion, named as a shared wallet's. */
export interface SharedOperation<
  B extends StructType = StructType,
> extends Omit<OperationSchema<B>, "name"> {
  readonly name: SharedOpName;
}

/** Policy version 1's fields: a shared wallet's rules. */
const POLICY_1_FIELDS = [
  ["version", u8],
  ["members", list(POLICY_MEMBER, POLICY_LIMITS.MEMBERS)],
  ["nodes", list(POLICY_NODE, POLICY_LIMITS.NODES)],
] as const;

/** 0x010a: a new shared wallet, with its rules. */
export const SHARED_CREATE_BODY = struct("SharedCreateBody", POLICY_1_FIELDS);

export const SHARED_CREATE: SharedOperation<typeof SHARED_CREATE_BODY> = {
  opType: SharedOpType.SHARED_CREATE,
  opVersion: 1,
  name: "SHARED_CREATE",
  primaryType: "SharedCreate",
  body: SHARED_CREATE_BODY,
};

/** 0x0105 at opVersion 1: a shared wallet's new rules. */
export const POLICY_SET_1_BODY = struct("PolicySetBody", POLICY_1_FIELDS);

export const POLICY_SET_1: SharedOperation<typeof POLICY_SET_1_BODY> = {
  opType: SharedOpType.POLICY_SET,
  opVersion: 1,
  name: "POLICY_SET",
  primaryType: "PolicySet",
  body: POLICY_SET_1_BODY,
};

/** 0x0106 at opVersion 1: a recovery of a shared wallet to new rules. */
export const RECOVERY_START_1_BODY = struct(
  "RecoveryStartBody",
  POLICY_1_FIELDS
);

export const RECOVERY_START_1: SharedOperation<typeof RECOVERY_START_1_BODY> = {
  opType: SharedOpType.RECOVERY_START,
  opVersion: 1,
  name: "RECOVERY_START",
  primaryType: "RecoveryStart",
  body: RECOVERY_START_1_BODY,
};

/**
 * The actions a proposal carries, by the name each form of the body takes
 * (`ProposalCreate2<name>`, `ProposalApprove3<name>`): a payment, new
 * rules, a recovery, and a cancel of a waiting change.
 */
export const PROPOSAL_PAIRS = {
  Transfer: { opType: 0x0901, opVersion: 1, action: BALANCE_TRANSFER_BODY },
  PolicySet: {
    opType: SharedOpType.POLICY_SET,
    opVersion: 1,
    action: POLICY_SET_1_BODY,
  },
  RecoveryStart: {
    opType: SharedOpType.RECOVERY_START,
    opVersion: 1,
    action: RECOVERY_START_1_BODY,
  },
  PolicyCancel: {
    opType: SharedOpType.POLICY_CANCEL,
    opVersion: 1,
    action: POLICY_CANCEL_BODY,
  },
} as const;

export type ProposalPairName = keyof typeof PROPOSAL_PAIRS;

/** The form of a body for an action's opType and opVersion; null for none. */
export function proposalPairOf(
  opType: number,
  opVersion: number
): ProposalPairName | null {
  const found = (
    Object.entries(PROPOSAL_PAIRS) as [
      ProposalPairName,
      (typeof PROPOSAL_PAIRS)[ProposalPairName],
    ][]
  ).find(([, pair]) => pair.opType === opType && pair.opVersion === opVersion);
  return found?.[0] ?? null;
}

/** How many creator indexes a proposal names: none, for now. */
export const MAX_CREATOR_INDICES = 64;

/** 0x0108 at opVersion 2: the body for one form of action. */
function proposalCreate2Body<A extends StructType>(name: string, action: A) {
  return struct(`ProposalCreate2${name}Body`, [
    ["account", bytes32],
    ["expiresAt", u64],
    ["opType", u16],
    ["opVersion", u16],
    ["action", action],
    ["creatorIndices", list(u32, MAX_CREATOR_INDICES)],
  ]);
}

/** A member's answer (opVersion 3's `act`): approve, take back, close. */
export const PROPOSAL_ACT = { APPROVE: 1, WITHDRAW: 2, CLOSE: 3 } as const;

/** 0x0109 at opVersion 3: the body for one form of action. */
function proposalApprove3Body<A extends StructType>(name: string, action: A) {
  return struct(`ProposalApprove3${name}Body`, [
    ["proposalId", bytes32],
    ["account", bytes32],
    ["opType", u16],
    ["opVersion", u16],
    ["action", action],
    ["expiresAt", u64],
    ["act", u8],
  ]);
}

function operation<B extends StructType>(
  name: "PROPOSAL_CREATE" | "PROPOSAL_APPROVE",
  opVersion: number,
  primaryType: string,
  body: B
): SharedOperation<B> {
  return {
    opType: SharedOpType[name],
    opVersion,
    name,
    primaryType,
    body,
  };
}

const { Transfer, PolicySet, RecoveryStart, PolicyCancel } = PROPOSAL_PAIRS;

/** PROPOSAL_CREATE at opVersion 2, one operation per form. */
export const PROPOSAL_CREATE_2 = {
  Transfer: operation(
    "PROPOSAL_CREATE",
    2,
    "ProposalCreate2Transfer",
    proposalCreate2Body("Transfer", Transfer.action)
  ),
  PolicySet: operation(
    "PROPOSAL_CREATE",
    2,
    "ProposalCreate2PolicySet",
    proposalCreate2Body("PolicySet", PolicySet.action)
  ),
  RecoveryStart: operation(
    "PROPOSAL_CREATE",
    2,
    "ProposalCreate2RecoveryStart",
    proposalCreate2Body("RecoveryStart", RecoveryStart.action)
  ),
  PolicyCancel: operation(
    "PROPOSAL_CREATE",
    2,
    "ProposalCreate2PolicyCancel",
    proposalCreate2Body("PolicyCancel", PolicyCancel.action)
  ),
} as const;

/** PROPOSAL_APPROVE at opVersion 3, one operation per form. */
export const PROPOSAL_APPROVE_3 = {
  Transfer: operation(
    "PROPOSAL_APPROVE",
    3,
    "ProposalApprove3Transfer",
    proposalApprove3Body("Transfer", Transfer.action)
  ),
  PolicySet: operation(
    "PROPOSAL_APPROVE",
    3,
    "ProposalApprove3PolicySet",
    proposalApprove3Body("PolicySet", PolicySet.action)
  ),
  RecoveryStart: operation(
    "PROPOSAL_APPROVE",
    3,
    "ProposalApprove3RecoveryStart",
    proposalApprove3Body("RecoveryStart", RecoveryStart.action)
  ),
  PolicyCancel: operation(
    "PROPOSAL_APPROVE",
    3,
    "ProposalApprove3PolicyCancel",
    proposalApprove3Body("PolicyCancel", PolicyCancel.action)
  ),
} as const;

/** 0x010c at opVersion 3: carry out a proposal, naming its action's pair. */
export const PROPOSAL_EXECUTE_3_BODY = struct("ProposalExecute3Body", [
  ["proposalId", bytes32],
  ["opType", u16],
  ["opVersion", u16],
]);

export const PROPOSAL_EXECUTE_3: SharedOperation<
  typeof PROPOSAL_EXECUTE_3_BODY
> = {
  opType: SharedOpType.PROPOSAL_EXECUTE,
  opVersion: 3,
  name: "PROPOSAL_EXECUTE",
  primaryType: "ProposalExecute3",
  body: PROPOSAL_EXECUTE_3_BODY,
};

export type SharedCreateBody = ValueOf<typeof SHARED_CREATE_BODY>;
export type PolicySet1Body = ValueOf<typeof POLICY_SET_1_BODY>;
export type ProposalExecute3Body = ValueOf<typeof PROPOSAL_EXECUTE_3_BODY>;
