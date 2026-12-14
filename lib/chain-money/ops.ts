/**
 * The money operations: fee sponsors (P61 "Fee sponsors: rule version
 * 11"), escrow (P61 "Escrow: rule version 11"), delayed large payments
 * (P61, rule version 17) and award delivery (CHAIN-SPEC 1.13). Field
 * order, CE types and list maxima are copied from the 6529 validator's
 * schema registry, chain-tx `schema.rs` at release 0.31.12 (commit
 * 0d5bd14f), each at opVersion 1.
 *
 * The sponsor and escrow operations are the money family's
 * (lib/chain/codec/families/money.ts), which the Transactions page signs;
 * their bodies are read from there. PAYMENT_HOLD and the two award
 * operations are only described here: no screen signs them yet
 * (notRunYet.ts).
 */
import { familyOperation, type OperationSchema } from "@/lib/chain/codec/ops";
import { MONEY_FAMILY } from "@/lib/chain/codec/families/money";
import {
  bytes,
  bytes32,
  struct,
  u128,
  u16,
  u8,
} from "@/lib/chain/codec/schema";

export {
  ESCROW_CREATE_BODY,
  ESCROW_PAYOUTS_MAX,
  FEE_SPONSOR_SET_BODY,
  MEMBER,
  SPONSOR_LIST_MAX,
  type EscrowCreateBody,
  type FeeSponsorSetBody,
} from "@/lib/chain/codec/families/money";

// ---------------------------------------------------------- fee sponsors

/** A beneficiary's kind (1.15's `Member`): an identity, or a wallet's address word. */
export const MEMBER_KIND = { IDENTITY: 1, ADDRESS: 2 } as const;

/**
 * `flags`: 1 pays failed transactions too; 5 pays them and tips. Tips
 * come only with failures and a daily limit for each beneficiary.
 */
export const SPONSOR_FLAGS = {
  NONE: 0,
  FAILURES: 1,
  FAILURES_AND_TIPS: 5,
} as const;

// ---------------------------------------------------------------- escrow

/** An escrow's template, fixed at its create. */
export const ESCROW_TEMPLATE = { HELD: 1, PRIZE: 2 } as const;

/** A held payment's controller: none for a prize, an identity or a wallet. */
export const ESCROW_CONTROLLER = { NONE: 0, IDENTITY: 1, ADDRESS: 2 } as const;

// ------------------------------------------------ delayed large payments

/** The held body's CE maximum (chain-tx `holds.rs` MAX_HELD_BODY_BYTES). */
const HELD_BODY_MAX = 65_536;

/**
 * PAYMENT_HOLD's `action` (chain-tx `holds.rs` HOLD and CANCEL). HOLD
 * carries the delayed operation's type, version and body with a zero
 * holdId; CANCEL a zero type and version, no body, and the holdId.
 */
export const HOLD_ACTION = { HOLD: 1, CANCEL: 2 } as const;

/** A CANCEL's holdId that cancels every hold the wallet has. */
export const ALL_HOLDS = `0x${"00".repeat(32)}` as const;

/** 0x0142, the body HOLD_ACTION describes. */
const PAYMENT_HOLD_BODY = struct("PaymentHoldBody", [
  ["action", u8],
  ["opType", u16],
  ["opVersion", u8],
  ["body", bytes(HELD_BODY_MAX)],
  ["holdId", bytes32],
]);

// ---------------------------------------------------------------- awards

/**
 * AWARD_DELIVERY_SET's `mode` (chain-tx `ops.rs` MODE_AUTO and
 * MODE_CLAIM): AUTO pays an account's awards out at each settle, CLAIM
 * keeps them for it to claim. Any other value is refused.
 */
export const AWARD_MODE = { AUTO: 1, CLAIM: 2 } as const;

/** An AWARD_CLAIM `amount` that claims all that is claimable. */
export const CLAIM_ALL = 0n;

/** 0x0904. */
const AWARD_DELIVERY_SET_BODY = struct("AwardDeliverySetBody", [["mode", u8]]);

/** 0x0905, up to `maxCredits` credits, which the rules cap too. */
const AWARD_CLAIM_BODY = struct("AwardClaimBody", [
  ["amount", u128],
  ["maxCredits", u16],
]);

// ------------------------------------------------------- the operations

/** One of these operations, as the codec's own. */
export type MoneyOperation = OperationSchema;

const { ops } = MONEY_FAMILY;

export const MONEY_OPERATIONS = {
  FEE_SPONSOR_SET: ops.FEE_SPONSOR_SET.codec,
  FEE_SPONSOR_REVOKE: ops.FEE_SPONSOR_REVOKE.codec,
  ESCROW_CREATE: ops.ESCROW_CREATE.codec,
  ESCROW_FUND: ops.ESCROW_FUND.codec,
  ESCROW_RELEASE: ops.ESCROW_RELEASE.codec,
  ESCROW_REFUND: ops.ESCROW_REFUND.codec,
  ESCROW_CANCEL: ops.ESCROW_CANCEL.codec,
  PAYMENT_HOLD: familyOperation(
    "PAYMENT_HOLD",
    0x0142,
    "PaymentHold",
    PAYMENT_HOLD_BODY
  ),
  AWARD_DELIVERY_SET: familyOperation(
    "AWARD_DELIVERY_SET",
    0x0904,
    "AwardDeliverySet",
    AWARD_DELIVERY_SET_BODY
  ),
  AWARD_CLAIM: familyOperation(
    "AWARD_CLAIM",
    0x0905,
    "AwardClaim",
    AWARD_CLAIM_BODY
  ),
} as const;

export type MoneyOpName = keyof typeof MONEY_OPERATIONS;
