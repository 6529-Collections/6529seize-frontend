import type { Hex } from "viem";

import type { OpSchema } from "./opSchema";
import type { SignedOpName } from "./signedOps";

/**
 * What a draft is checked against (checkedDraft.ts): what the page asks
 * the node to draft, and the chain's figures and the page's own.
 *
 * Part of the draft check: only lib/chain-transactions/ imports it; a
 * screen imports checkedDraft or flow.
 */

/** What the page asks the node to draft. */
export interface DraftAsk {
  /**
   * The operation, by its name in signedOps.ts: a variant body's form by
   * its own (SERVING_GRANT_OWN), which is drafted under the operation's.
   */
  readonly opType: SignedOpName;
  /** Its version: the one its codec writes (signedOps.ts), or it is refused. */
  readonly opVersion: number;
  /** The identity it acts for; null for the wallet itself (principal zero). */
  readonly principal: Hex | null;
  readonly keyType: 1;
  /** The wallet the header names: its keyId is this address's word. */
  readonly signer: Hex;
  readonly nonceLane: number;
  readonly body: Readonly<Record<string, unknown>>;
  /** Fee mode 1 with the allowance that pays; absent for the signer's own fee. */
  readonly feeMode?: 1;
  readonly sponsorRef?: Hex;
  /** A place kept from a refused draft: its nonce. */
  readonly nonce?: string;
  /**
   * Entry 0's key when a member of the signer wallet's own rules signs for
   * it (chain-api draft.rs `member`); absent when the signer signs itself.
   */
  readonly member?: Hex;
  /** Every signature entry after entry 0 the draft must carry, in order. */
  readonly signers?: readonly SignerRole[];
  /**
   * The draft request's own lists, sent only when given: the co-signers
   * (role 2), and the wallets of the identity IDENTITY_MERGE merges (role
   * 5). Left out, the node lists them itself where the chain lets it.
   */
  readonly cosigners?: readonly Hex[];
  readonly mergeSources?: readonly Hex[];
}

/**
 * One signature entry of a transaction: its role as the chain numbers it
 * (chain-tx header.rs: 0 the signer, 2 a co-signer, 4 IDENTITY_JOIN's
 * joining wallet, 5 a wallet of the identity IDENTITY_MERGE merges) and
 * the wallet that gives it.
 */
export interface SignerRole {
  readonly role: number;
  readonly signer: Hex;
}

/** The chain's figures and the page's own that the check reads. */
export interface DraftCheckContext {
  /** The network the page signs for, read before the draft. */
  readonly networkId: Hex | null;
  /** The rule version at the head's next slot (GET /v1/ops). */
  readonly ruleVersion: number;
  /** The longest window a transaction may have (GET /v1/ops). */
  readonly maxValidityMs: number;
  /** The fee limit the page showed before Sign, in base units. */
  readonly mostFee: bigint | null;
  /** The most work the page takes. */
  readonly mostWork: bigint | null;
  /** This computer's clock, ms. */
  readonly clock: number;
  /** The operations the chain runs, with their bodies (GET /v1/ops). */
  readonly schemas: readonly OpSchema[];
}
