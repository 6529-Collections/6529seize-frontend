import type { OperationSchema } from "../ops";

/** One body field as the chain's schema registry names it for EIP-712. */
export type PinnedField = readonly [name: string, type: string];

/**
 * An operation a family file adds to those the Transactions page signs.
 * The page builds its own copy of every draft from these and checks the
 * node's draft against it (lib/chain-transactions/checkedDraft.ts).
 *
 * An operation at any version (POLICY_SET 2, say: `familyOperation`'s
 * `{ opVersion }`), its structs nested as deep as its body has them.
 *
 * A variant body has a primary type for each of its forms, which its case
 * or the action it carries picks. Each form is an entry of its own, keyed
 * by the operation's name, "_" and the form's (SERVING_GRANT_OWN,
 * PROPOSAL_CREATE_TRANSFER), its codec named as the operation:
 * - a case (SERVING_GRANT's) with `familyOperation`'s `{ variantCase }`;
 * - an action (PROPOSAL_CREATE 2's, PROPOSAL_APPROVE 3's) with `pair`.
 *
 * A family file imports only from ../ops, ../schema and ./types, or from a
 * codec file beside them that itself imports only from those, or from
 * another such file (../walletOps, ../sharedOps). signedOps.ts and
 * typedDataTypes.ts import the families, so an import of either back would
 * make a cycle in which a family's values are undefined when it loads.
 * families.test.ts holds every family file to this.
 */
export interface FamilyOp {
  /**
   * Its encoding: `familyOperation(name, code, primaryType, body,
   * { opVersion, variantCase })`.
   */
  readonly codec: OperationSchema;
  /**
   * For a form the action in its body picks: that action's opType and
   * opVersion, which the body's own `opType` and `opVersion` fields must
   * hold. The draft check refuses an ask for any other action.
   */
  readonly pair?: readonly [opType: number, opVersion: number];
  /**
   * The rule version the chain opens it at, for one it runs only from a
   * later rule version than its first; left out otherwise. The draft check
   * refuses it while the chain's rule version is below this, whatever
   * GET /v1/ops lists.
   */
  readonly fromRule?: number;
  /**
   * The nonce lanes it may wait in, as the 6529 validator app gives them
   * (wallet-api.js LANES and lanesOf); the everyday lanes when left out.
   */
  readonly lanes?: readonly number[];
  /** Body fields a page may leave out, which are sent as zero. */
  readonly optional?: readonly string[];
  /**
   * Its body's EIP-712 fields, copied from the chain's schema registry
   * (chain-tx `schema.rs`) and not made from the codec: a draft is checked
   * against these, never against types the gateway sends.
   */
  readonly pinned: readonly PinnedField[];
}

/** A family's operations by name, and the nested structs their bodies use. */
export interface OpFamily {
  readonly ops: Readonly<Record<string, FamilyOp>>;
  /** Each nested struct's pinned fields, by its EIP-712 type name. */
  readonly nested?: Readonly<Record<string, readonly PinnedField[]>>;
}
