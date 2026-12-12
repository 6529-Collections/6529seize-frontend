import type { DraftAsk } from "@/lib/chain-transactions/checkedDraft";
import type { SignedOpName } from "@/lib/chain-transactions/signedOps";

import type { TxExample, TypeVector } from "../signedOpVectors";

/**
 * What one family file's operations bring to checkedDraft.test.ts: an
 * ask for each (made-up data), the lanes the 6529 validator app gives any
 * that doesn't wait in the everyday ones, the validator's type vectors and
 * its whole transactions (crates/chain-tx/vectors), each with its file and
 * sha256 named in a comment. The first form by case, the first form by
 * action and the first operation at a later version to be added each
 * bring a whole transaction.
 */
export interface FamilyFixtures {
  readonly asks: readonly FamilyAsk[];
  readonly lanes: Readonly<Partial<Record<SignedOpName, readonly number[]>>>;
  readonly vectors: Readonly<Partial<Record<SignedOpName, TypeVector>>>;
  readonly examples: Readonly<Partial<Record<SignedOpName, TxExample>>>;
}

/** An ask for `op`, for the identity unless `over` says otherwise. */
export interface FamilyAsk {
  readonly op: SignedOpName;
  readonly body: Readonly<Record<string, unknown>>;
  readonly over?: Partial<DraftAsk>;
}
