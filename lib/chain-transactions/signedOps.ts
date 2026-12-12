import {
  BALANCE_TRANSFER,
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

/**
 * An operation the Transactions page signs: its encoding, which also names
 * its code, version and EIP-712 primary type; the nonce lanes it may wait
 * in; and the body fields a page may leave out, which are sent as zero.
 */
interface SignedOp {
  readonly codec: OperationSchema;
  readonly lanes: readonly number[];
  readonly optional: readonly string[];
}

/** Lanes 8 to 15: recoveries, stops and locks, so a thief can't fill them. */
const SAFETY_LANES = [8, 9, 10, 11, 12, 13, 14, 15] as const;

/** The lanes every other change waits in: 0, 1 and 4 to 7, never 2 or 3. */
const EVERYDAY_LANES = [0, 1, 4, 5, 6, 7] as const;

const signed = (
  codec: OperationSchema,
  lanes: readonly number[] = EVERYDAY_LANES,
  optional: readonly string[] = []
): SignedOp => ({ codec, lanes, optional });

/**
 * Each operation the page signs, by name. The lanes are the 6529 validator
 * app's (wallet-api.js LANES): a payment in lane 0, or 3 while it is held;
 * an identity's creation and a claim in lane 0; a wallet's removal also in
 * a safety lane, so a stolen wallet's removal has a line of its own; a
 * nonce skip in any lane, since it is sent from another line than the gap
 * it fills; everything else in the everyday lanes.
 */
export const SIGNED_OPS = {
  BALANCE_TRANSFER: signed(BALANCE_TRANSFER, [0, 3], ["memo"]),
  PENDING_CLAIM: signed(PENDING_CLAIM, [0]),
  IDENTITY_CREATE: signed(IDENTITY_CREATE, [0], ["legacyId"]),
  PROFILE_REPLACE: signed(PROFILE_REPLACE),
  HANDLE_CLAIM: signed(HANDLE_CLAIM),
  HANDLE_RELEASE: signed(HANDLE_RELEASE),
  PROFILE_STATEMENT_SET: signed(PROFILE_STATEMENT_SET),
  PROFILE_STATEMENT_REMOVE: signed(PROFILE_STATEMENT_REMOVE),
  RATING_SET: signed(RATING_SET),
  IDENTITY_JOIN: signed(IDENTITY_JOIN),
  IDENTITY_REMOVE: signed(IDENTITY_REMOVE, [
    ...EVERYDAY_LANES,
    ...SAFETY_LANES,
  ]),
  IDENTITY_EXIT: signed(IDENTITY_EXIT),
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
} as const satisfies Readonly<Record<string, SignedOp>>;

export type SignedOpName = keyof typeof SIGNED_OPS;
