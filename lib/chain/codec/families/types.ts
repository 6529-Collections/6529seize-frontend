import type { OperationSchema } from "../ops";

/** One body field as the chain's schema registry names it for EIP-712. */
export type PinnedField = readonly [name: string, type: string];

/**
 * An operation a family file adds to those the Transactions page signs.
 * The page builds its own copy of every draft from these and checks the
 * node's draft against it (lib/chain-transactions/checkedDraft.ts).
 *
 * For now, an operation at opVersion 1 only, with one primary type and
 * nested structs one level deep. POLICY_SET 2, RECOVERY_START 2,
 * PROPOSAL_CREATE 2, PROPOSAL_APPROVE 3 and PROPOSAL_EXECUTE 3 (the
 * versions the 6529 validator app sends) and variant bodies such as
 * SERVING_GRANT's can't be added until the draft check takes other
 * versions and cases.
 *
 * A family file imports only from ../ops, ../schema and ./types.
 * signedOps.ts and typedDataTypes.ts import the families, so an import of
 * either back would make a cycle in which a family's values are undefined
 * when it loads.
 */
export interface FamilyOp {
  /** Its encoding: `familyOperation(name, code, primaryType, body)`. */
  readonly codec: OperationSchema;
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
