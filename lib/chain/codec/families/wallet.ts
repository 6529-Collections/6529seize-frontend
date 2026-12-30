import { familyOperation, type OperationSchema } from "../ops";
import type { StructType } from "../schema";
import { PROPOSAL_EXECUTE_3, SHARED_CREATE } from "../sharedOps";
import {
  CAPABILITY_ACCEPT,
  POLICY_SET_2,
  RECOVERY_START_2,
  WALLET_LOCK,
  WALLET_OP_LANES,
} from "../walletOps";
import type { OpFamily, PinnedField } from "./types";

/**
 * A wallet's own rules: shared wallets and their proposals, signing
 * rules, recovery, locks and permissions.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/wallet.ts.
 *
 * But one whose body the page pins already (lib/chain-identity
 * typedDataTypes.ts: CAPABILITY_GRANT, CAPABILITY_REVOKE and
 * POLICY_CANCEL) goes in SIGNED_OPS directly, in a block of its own: the
 * family check refuses a family operation whose type is the page's own.
 *
 * POLICY_SET 2, RECOVERY_START 2 and PROPOSAL_EXECUTE 3 are added at their
 * versions. PROPOSAL_CREATE 2 and PROPOSAL_APPROVE 3, whose primary type
 * the action in their body picks, are not here yet: they come one form
 * per action, each with its `pair` (types.ts `FamilyOp`), with the
 * validator's whole transaction of a first form.
 *
 * The bodies are those of ../walletOps and ../sharedOps, which import only
 * from ../ops, ../schema and each other.
 */

/** An operation of ../walletOps or ../sharedOps, at its own version. */
const asFamily = <B extends StructType>(
  op: OperationSchema<B>
): OperationSchema<B> =>
  familyOperation(op.name, op.opType, op.primaryType, op.body, {
    opVersion: op.opVersion,
  });

/** A member of a wallet's rules, and a node of a class's rule. */
const NESTED = {
  PolicyMember: [
    ["kind", "uint8"],
    ["id", "bytes32"],
  ],
  PolicyNode: [
    ["class", "uint8"],
    ["op", "uint8"],
    ["inputs", "uint8[]"],
    ["arg", "bytes"],
  ],
} as const satisfies Readonly<Record<string, readonly PinnedField[]>>;

/** Policy version 1's fields, which a shared wallet's rules have. */
const POLICY_1_PINS = [
  ["version", "uint8"],
  ["members", "PolicyMember[]"],
  ["nodes", "PolicyNode[]"],
] as const satisfies readonly PinnedField[];

/** Policy version 2's: version 1's, then the wallet's limits. */
const POLICY_2_PINS = [
  ...POLICY_1_PINS,
  ["dailyLimit", "uint128"],
  ["recoveryDelayDays", "uint16"],
  ["soloStop", "uint8"],
] as const satisfies readonly PinnedField[];

export const WALLET_FAMILY = {
  ops: {
    WALLET_LOCK: {
      codec: asFamily(WALLET_LOCK),
      lanes: WALLET_OP_LANES.WALLET_LOCK,
      pinned: [["action", "uint8"]],
    },
    POLICY_SET: {
      codec: asFamily(POLICY_SET_2),
      lanes: WALLET_OP_LANES.POLICY_SET,
      pinned: POLICY_2_PINS,
    },
    RECOVERY_START: {
      codec: asFamily(RECOVERY_START_2),
      lanes: WALLET_OP_LANES.RECOVERY_START,
      pinned: [...POLICY_2_PINS, ["starters", "uint16"]],
    },
    SHARED_CREATE: {
      codec: asFamily(SHARED_CREATE),
      pinned: POLICY_1_PINS,
    },
    PROPOSAL_EXECUTE: {
      codec: asFamily(PROPOSAL_EXECUTE_3),
      pinned: [
        ["proposalId", "bytes32"],
        ["opType", "uint16"],
        ["opVersion", "uint16"],
      ],
    },
    CAPABILITY_ACCEPT: {
      codec: asFamily(CAPABILITY_ACCEPT),
      pinned: [
        ["grantId", "bytes32"],
        ["expectedVersion", "uint32"],
        ["accept", "bool"],
      ],
    },
  },
  nested: NESTED,
} as const satisfies OpFamily;
