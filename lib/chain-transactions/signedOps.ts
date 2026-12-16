import {
  BALANCE_TRANSFER,
  CAPABILITY_GRANT,
  DELEGATION_MANAGER_REVOKE,
  DELEGATION_MANAGER_SET,
  DELEGATION_RENOUNCE,
  DELEGATION_REVOKE,
  DELEGATION_SET,
  HANDLE_CLAIM,
  HANDLE_RELEASE,
  IDENTITY_CREATE,
  IDENTITY_EXIT,
  IDENTITY_JOIN,
  IDENTITY_MERGE,
  IDENTITY_MERGE_STEP,
  IDENTITY_REMOVE,
  NONCE_SKIP,
  PENDING_CLAIM,
  PROFILE_REPLACE,
  PROFILE_STATEMENT_REMOVE,
  PROFILE_STATEMENT_SET,
  PTDH_END_SET,
  PTDH_GRANT,
  PTDH_RATE,
  PTDH_REVOKE,
  RATING_SET,
  type OperationSchema,
} from "@/lib/chain/codec/ops";
import { FAMILY_OPS } from "@/lib/chain/codec/families";
import type { FamilyOp } from "@/lib/chain/codec/families/types";
import {
  CAPABILITY_REVOKE,
  POLICY_CANCEL,
  WALLET_OP_LANES,
} from "@/lib/chain/codec/walletOps";

/**
 * An operation the Transactions page signs: its encoding, which also names
 * its code, version and EIP-712 primary type; the nonce lanes it may wait
 * in; and the body fields a page may leave out, which are sent as zero.
 * A form of a variant body that the action it carries picks also names
 * that action's opType and opVersion (families/types.ts `FamilyOp.pair`).
 * One the chain opens at a later rule version names it (`FamilyOp.fromRule`).
 */
interface SignedOp {
  readonly codec: OperationSchema;
  readonly lanes: readonly number[];
  readonly optional: readonly string[];
  readonly pair?: readonly [opType: number, opVersion: number];
  readonly fromRule?: number;
}

/** The lanes every other change waits in: 0, 1 and 4 to 7, never 2 or 3. */
const EVERYDAY_LANES = [0, 1, 4, 5, 6, 7] as const;

const signed = (
  codec: OperationSchema,
  lanes: readonly number[] = EVERYDAY_LANES,
  optional: readonly string[] = []
): SignedOp => ({ codec, lanes, optional });

/** The family files' operations (lib/chain/codec/families), as signed. */
const fromFamilies = <const T extends Readonly<Record<string, FamilyOp>>>(
  ops: T
): { readonly [K in keyof T]: SignedOp } =>
  Object.fromEntries(
    Object.entries(ops).map(([name, op]) => [
      name,
      {
        ...signed(op.codec, op.lanes, op.optional),
        ...(op.pair === undefined ? {} : { pair: op.pair }),
        ...(op.fromRule === undefined ? {} : { fromRule: op.fromRule }),
      },
    ])
  ) as { readonly [K in keyof T]: SignedOp };

/**
 * Each operation the page signs, by name: the family files' first, then
 * those below, so none of them can replace one here (families.test.ts
 * keeps them apart). The lanes are the 6529 validator
 * app's (wallet-api.js LANES and lanesOf, crates/node-ui/assets/wallet-api.js
 * at validator commit 0d5bd14f, sha256
 * 3203fe83986722a00faf474fa61cb5e0baf9259e12158e1b3cf186c1b0f22208): a
 * payment in lane 0, or 3 while it is held; an identity's creation and a
 * claim in lane 0; a nonce skip in any lane, since it is sent from another
 * line than the gap it fills; everything else in the everyday lanes.
 *
 * The app also lets a wallet's removal wait in lanes 8 to 15, the lines
 * kept for recoveries, stops and locks, but only where it knows the
 * wallet's own signing rules (wallet-api.js rulesProblem). This page
 * doesn't read them, so a removal here waits in the everyday lanes.
 */
export const SIGNED_OPS = {
  ...fromFamilies(FAMILY_OPS),
  BALANCE_TRANSFER: signed(BALANCE_TRANSFER, [0, 3], ["memo"]),
  PENDING_CLAIM: signed(PENDING_CLAIM, [0]),
  IDENTITY_CREATE: signed(IDENTITY_CREATE, [0], ["legacyId"]),
  PROFILE_REPLACE: signed(PROFILE_REPLACE),
  HANDLE_CLAIM: signed(HANDLE_CLAIM),
  HANDLE_RELEASE: signed(HANDLE_RELEASE),
  PROFILE_STATEMENT_SET: signed(PROFILE_STATEMENT_SET),
  PROFILE_STATEMENT_REMOVE: signed(PROFILE_STATEMENT_REMOVE),
  RATING_SET: signed(RATING_SET),
  // Also needs the joining wallet's own signature (wallet-api.js entriesOf),
  // and signAndSubmit sends the first signature only: no screen may offer it
  // until a change can be signed by more than one wallet.
  IDENTITY_JOIN: signed(IDENTITY_JOIN),
  IDENTITY_REMOVE: signed(IDENTITY_REMOVE),
  IDENTITY_EXIT: signed(IDENTITY_EXIT),
  // Also needs the signatures of the identity merged into this one
  // (wallet-api.js entriesOf), and signAndSubmit sends the first signature
  // only: no screen may offer it until a change can be signed by more than
  // one wallet.
  IDENTITY_MERGE: signed(IDENTITY_MERGE),
  IDENTITY_MERGE_STEP: signed(IDENTITY_MERGE_STEP),
  DELEGATION_SET: signed(DELEGATION_SET),
  DELEGATION_REVOKE: signed(DELEGATION_REVOKE),
  DELEGATION_MANAGER_SET: signed(DELEGATION_MANAGER_SET),
  DELEGATION_MANAGER_REVOKE: signed(DELEGATION_MANAGER_REVOKE),
  DELEGATION_RENOUNCE: signed(DELEGATION_RENOUNCE),
  PTDH_GRANT: signed(PTDH_GRANT),
  PTDH_REVOKE: signed(PTDH_REVOKE),
  PTDH_END_SET: signed(PTDH_END_SET),
  PTDH_RATE: signed(PTDH_RATE),
  NONCE_SKIP: signed(NONCE_SKIP, [...Array(16).keys()]),
  // The wallet group's operations whose bodies the page pins already
  // (typedDataTypes.ts), so a family file can't add them
  // (families/wallet.ts): a permission given and ended, and a waiting
  // change stopped, each in the nonce lanes the validator app gives it
  // (walletOps.ts WALLET_OP_LANES).
  CAPABILITY_GRANT: signed(CAPABILITY_GRANT),
  CAPABILITY_REVOKE: signed(
    CAPABILITY_REVOKE,
    WALLET_OP_LANES.CAPABILITY_REVOKE,
    ["p2pSeqCutoff"]
  ),
  POLICY_CANCEL: signed(POLICY_CANCEL, WALLET_OP_LANES.POLICY_CANCEL),
} as const satisfies Readonly<Record<string, SignedOp>>;

export type SignedOpName = keyof typeof SIGNED_OPS;

/**
 * Whether the chain doesn't take `op` yet at `ruleVersion`, the rule
 * version GET /v1/ops gives (reads.ts `OpsFacts.ruleVersion`): true only
 * for an operation the chain opens at a later rule version (`fromRule`),
 * while `ruleVersion` is below that one. The draft check refuses it then,
 * whatever the list says, and a screen for it says the chain doesn't take
 * it yet.
 */
export function notOpenYet(op: SignedOpName, ruleVersion: number): boolean {
  const { fromRule } = SIGNED_OPS[op];
  return fromRule !== undefined && ruleVersion < fromRule;
}
