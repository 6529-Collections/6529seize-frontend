import type { DraftAsk } from "@/lib/chain-transactions/checkedDraft";
import type { SignedOpName } from "@/lib/chain-transactions/signedOps";

import type { TypeVector } from "../signedOpVectors";

/**
 * What one family file's operations bring to checkedDraft.test.ts: an
 * ask for each (made-up data), the lanes the 6529 validator app gives any
 * that doesn't wait in the everyday ones, and the validator's type
 * vectors (crates/chain-tx/vectors), each with its file and sha256 named
 * in a comment.
 */
export interface FamilyFixtures {
  readonly asks: readonly FamilyAsk[];
  readonly lanes: Readonly<Partial<Record<SignedOpName, readonly number[]>>>;
  readonly vectors: Readonly<Partial<Record<SignedOpName, TypeVector>>>;
}

/** An ask for `op`, for the identity unless `over` says otherwise. */
export interface FamilyAsk {
  readonly op: SignedOpName;
  readonly body: Readonly<Record<string, unknown>>;
  readonly over?: Partial<DraftAsk>;
}
