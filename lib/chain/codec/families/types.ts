import type { OperationSchema } from "../ops";

/** One body field as the chain's schema registry names it for EIP-712. */
export type PinnedField = readonly [name: string, type: string];

/**
 * An operation a family file adds to those the Transactions page signs.
 * The page builds its own copy of every draft from these and checks the
 * node's draft against it (lib/chain-transactions/checkedDraft.ts).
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
