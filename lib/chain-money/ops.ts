/**
 * The bodies of the money operations the Transactions page will sign: fee
 * sponsors (P61 "Fee sponsors: rule version 11"), escrow (P61 "Escrow:
 * rule version 11"), delayed large payments (P61, rule version 17) and
 * award delivery (CHAIN-SPEC 1.13). Field order, CE types and list maxima
 * are copied from the 6529 validator's schema registry, chain-tx
 * `schema.rs` at release 0.31.12 (commit 0d5bd14f), each at opVersion 1.
 *
 * Nothing here is registered for signing yet: SIGNED_OPS, the pinned
 * typed data and the codec's own tables don't list these operations.
 */
import {
  address,
  bytes,
  bytes32,
  list,
  set,
  struct,
  u128,
  u16,
  u64,
  u8,
  type StructType,
  type ValueOf,
} from "@/lib/chain/codec/schema";

// ---------------------------------------------------------- fee sponsors

/** A beneficiary's kind (1.15's `Member`): an identity, or a wallet's address word. */
export const MEMBER_KIND = { IDENTITY: 1, ADDRESS: 2 } as const;

/**
 * FEE_SPONSOR_SET's lists' CE maxima, which are also the rule's
 * (chain-tx `sponsor.rs` MAX_BENEFICIARIES and MAX_OPS).
 */
export const SPONSOR_LIST_MAX = { BENEFICIARIES: 8, OPS: 32 } as const;

/**
 * `flags`: 1 pays failed transactions too; 5 pays them and tips. Tips
 * come only with failures and a daily limit for each beneficiary.
 */
export const SPONSOR_FLAGS = {
  NONE: 0,
  FAILURES: 1,
  FAILURES_AND_TIPS: 5,
} as const;

/** 1.15's `Member`: an identity's id, or a wallet as its address word. */
export const MEMBER = struct("Member", [
  ["kind", u8],
  ["value", bytes32],
]);

/** 0x0A01, P61's form. Both lists are CE sets, so ascending and never repeated. */
export const FEE_SPONSOR_SET_BODY = struct("FeeSponsorSetBody", [
  ["beneficiaries", set(MEMBER, SPONSOR_LIST_MAX.BENEFICIARIES)],
  ["ops", set(u16, SPONSOR_LIST_MAX.OPS)],
  ["perActionCap", u128],
  ["perBeneficiaryCap", u128],
  ["totalCap", u128],
  ["perBeneficiaryDayCap", u128],
  ["perBeneficiaryDayFailCap", u128],
  ["flags", u8],
  ["expiresAt", u64],
]);

/** 0x0A02, P61's form. */
const FEE_SPONSOR_REVOKE_BODY = struct("FeeSponsorRevokeBody", [
  ["allowanceId", bytes32],
]);

// ---------------------------------------------------------------- escrow

/** An escrow's template, fixed at its create. */
export const ESCROW_TEMPLATE = { HELD: 1, PRIZE: 2 } as const;

/** A held payment's controller: none for a prize, an identity or a wallet. */
export const ESCROW_CONTROLLER = { NONE: 0, IDENTITY: 1, ADDRESS: 2 } as const;

/** ESCROW_CREATE's payouts: at most 16, the most winners a result holds. */
export const ESCROW_PAYOUTS_MAX = 16;

/** A payout: a held payment's payee with rank 0, or a prize's place with payee zero. */
const ESCROW_PAYOUT = struct("EscrowPayout", [
  ["rank", u8],
  ["payee", address],
  ["amount", u128],
]);

/** 0x0B01. `payouts` is a CE list: the step-6 rules keep it in order. */
export const ESCROW_CREATE_BODY = struct("EscrowCreateBody", [
  ["template", u16],
  ["assetId", bytes32],
  ["target", u128],
  ["initialAmount", u128],
  ["controllerKind", u8],
  ["controller", bytes32],
  ["decisionId", bytes32],
  ["resultTime", u64],
  ["deadline", u64],
  ["refundTo", address],
  ["payouts", list(ESCROW_PAYOUT, ESCROW_PAYOUTS_MAX)],
]);

/** 0x0B02. */
const ESCROW_FUND_BODY = struct("EscrowFundBody", [
  ["escrowId", bytes32],
  ["amount", u128],
]);

/** 0x0B03. */
const ESCROW_RELEASE_BODY = struct("EscrowReleaseBody", [
  ["escrowId", bytes32],
]);

/** 0x0B04. */
const ESCROW_REFUND_BODY = struct("EscrowRefundBody", [["escrowId", bytes32]]);

/** 0x0B05. */
const ESCROW_CANCEL_BODY = struct("EscrowCancelBody", [["escrowId", bytes32]]);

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

/** One of these operations at opVersion 1, shaped as the codec's own. */
export interface MoneyOperation<B extends StructType = StructType> {
  readonly opType: number;
  readonly opVersion: 1;
  readonly name: string;
  /** EIP-712 primary type, `<Name>(TxHeader header,<Name>Body body)`. */
  readonly primaryType: string;
  readonly body: B;
}

const operation = <const B extends StructType>(
  name: string,
  opType: number,
  primaryType: string,
  body: B
): MoneyOperation<B> => ({ opType, opVersion: 1, name, primaryType, body });

export const MONEY_OPERATIONS = {
  FEE_SPONSOR_SET: operation(
    "FEE_SPONSOR_SET",
    0x0a01,
    "FeeSponsorSet",
    FEE_SPONSOR_SET_BODY
  ),
  FEE_SPONSOR_REVOKE: operation(
    "FEE_SPONSOR_REVOKE",
    0x0a02,
    "FeeSponsorRevoke",
    FEE_SPONSOR_REVOKE_BODY
  ),
  ESCROW_CREATE: operation(
    "ESCROW_CREATE",
    0x0b01,
    "EscrowCreate",
    ESCROW_CREATE_BODY
  ),
  ESCROW_FUND: operation("ESCROW_FUND", 0x0b02, "EscrowFund", ESCROW_FUND_BODY),
  ESCROW_RELEASE: operation(
    "ESCROW_RELEASE",
    0x0b03,
    "EscrowRelease",
    ESCROW_RELEASE_BODY
  ),
  ESCROW_REFUND: operation(
    "ESCROW_REFUND",
    0x0b04,
    "EscrowRefund",
    ESCROW_REFUND_BODY
  ),
  ESCROW_CANCEL: operation(
    "ESCROW_CANCEL",
    0x0b05,
    "EscrowCancel",
    ESCROW_CANCEL_BODY
  ),
  PAYMENT_HOLD: operation(
    "PAYMENT_HOLD",
    0x0142,
    "PaymentHold",
    PAYMENT_HOLD_BODY
  ),
  AWARD_DELIVERY_SET: operation(
    "AWARD_DELIVERY_SET",
    0x0904,
    "AwardDeliverySet",
    AWARD_DELIVERY_SET_BODY
  ),
  AWARD_CLAIM: operation("AWARD_CLAIM", 0x0905, "AwardClaim", AWARD_CLAIM_BODY),
} as const;

export type MoneyOpName = keyof typeof MONEY_OPERATIONS;

export type FeeSponsorSetBody = ValueOf<typeof FEE_SPONSOR_SET_BODY>;
export type EscrowCreateBody = ValueOf<typeof ESCROW_CREATE_BODY>;
