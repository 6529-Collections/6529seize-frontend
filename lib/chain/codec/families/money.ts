import { familyOperation } from "../ops";
import {
  address,
  bytes32,
  list,
  set,
  struct,
  u128,
  u16,
  u64,
  u8,
  type ValueOf,
} from "../schema";
import type { OpFamily } from "./types";

/**
 * Money: escrow, awards, fee sponsors and held payments.
 *
 * Each operation this group's screens sign is added here and nowhere
 * else: its encoding (`familyOperation`), lanes, optional fields and
 * pinned EIP-712 fields, with any nested struct in `nested`. Its draft
 * asks, lanes and the validator's vectors go in
 * __tests__/lib/chain-transactions/fixtures/families/money.ts.
 *
 * Here: fee sponsors (P61 "Fee sponsors: rule version 11") and escrow
 * (P61 "Escrow: rule version 11"), each at opVersion 1. Field order, CE
 * types, list maxima and the pinned fields are copied from the validator's
 * schema registry, chain-tx `schema.rs` at release 0.31.12 (commit
 * 0d5bd14f). All seven wait in the everyday lanes (wallet-api.js LANES
 * names none of them). PAYMENT_HOLD and the two award operations are not
 * here: no screen signs them until the 6529 Network reads what they change
 * (lib/chain-money/notRunYet.ts).
 */

/**
 * FEE_SPONSOR_SET's lists' CE maxima, which are also the rule's
 * (chain-tx `sponsor.rs` MAX_BENEFICIARIES and MAX_OPS).
 */
export const SPONSOR_LIST_MAX = { BENEFICIARIES: 8, OPS: 32 } as const;

/** ESCROW_CREATE's payouts: at most 16, the most winners a result holds. */
export const ESCROW_PAYOUTS_MAX = 16;

/**
 * 1.15's `Member`: an identity's id, or a wallet as its address word. The
 * page pins it already, for the Waves groups (typedDataTypes.ts).
 */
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

/** The body of each operation that names one escrow, and nothing else. */
const escrowIdBody = (name: string) => struct(name, [["escrowId", bytes32]]);

export const MONEY_FAMILY = {
  ops: {
    FEE_SPONSOR_SET: {
      codec: familyOperation(
        "FEE_SPONSOR_SET",
        0x0a01,
        "FeeSponsorSet",
        FEE_SPONSOR_SET_BODY
      ),
      pinned: [
        ["beneficiaries", "Member[]"],
        ["ops", "uint16[]"],
        ["perActionCap", "uint128"],
        ["perBeneficiaryCap", "uint128"],
        ["totalCap", "uint128"],
        ["perBeneficiaryDayCap", "uint128"],
        ["perBeneficiaryDayFailCap", "uint128"],
        ["flags", "uint8"],
        ["expiresAt", "uint64"],
      ],
    },
    FEE_SPONSOR_REVOKE: {
      codec: familyOperation(
        "FEE_SPONSOR_REVOKE",
        0x0a02,
        "FeeSponsorRevoke",
        struct("FeeSponsorRevokeBody", [["allowanceId", bytes32]])
      ),
      pinned: [["allowanceId", "bytes32"]],
    },
    ESCROW_CREATE: {
      codec: familyOperation(
        "ESCROW_CREATE",
        0x0b01,
        "EscrowCreate",
        ESCROW_CREATE_BODY
      ),
      pinned: [
        ["template", "uint16"],
        ["assetId", "bytes32"],
        ["target", "uint128"],
        ["initialAmount", "uint128"],
        ["controllerKind", "uint8"],
        ["controller", "bytes32"],
        ["decisionId", "bytes32"],
        ["resultTime", "uint64"],
        ["deadline", "uint64"],
        ["refundTo", "address"],
        ["payouts", "EscrowPayout[]"],
      ],
    },
    ESCROW_FUND: {
      codec: familyOperation(
        "ESCROW_FUND",
        0x0b02,
        "EscrowFund",
        struct("EscrowFundBody", [
          ["escrowId", bytes32],
          ["amount", u128],
        ])
      ),
      pinned: [
        ["escrowId", "bytes32"],
        ["amount", "uint128"],
      ],
    },
    ESCROW_RELEASE: {
      codec: familyOperation(
        "ESCROW_RELEASE",
        0x0b03,
        "EscrowRelease",
        escrowIdBody("EscrowReleaseBody")
      ),
      pinned: [["escrowId", "bytes32"]],
    },
    ESCROW_REFUND: {
      codec: familyOperation(
        "ESCROW_REFUND",
        0x0b04,
        "EscrowRefund",
        escrowIdBody("EscrowRefundBody")
      ),
      pinned: [["escrowId", "bytes32"]],
    },
    ESCROW_CANCEL: {
      codec: familyOperation(
        "ESCROW_CANCEL",
        0x0b05,
        "EscrowCancel",
        escrowIdBody("EscrowCancelBody")
      ),
      pinned: [["escrowId", "bytes32"]],
    },
  },
  nested: {
    EscrowPayout: [
      ["rank", "uint8"],
      ["payee", "address"],
      ["amount", "uint128"],
    ],
  },
} as const satisfies OpFamily;

export type FeeSponsorSetBody = ValueOf<typeof FEE_SPONSOR_SET_BODY>;
export type EscrowCreateBody = ValueOf<typeof ESCROW_CREATE_BODY>;
