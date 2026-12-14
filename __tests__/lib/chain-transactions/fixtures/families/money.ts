import type { Hex } from "viem";

import type { FamilyFixtures } from "./types";

/**
 * Made-up asks, and the validator's lanes, vectors and examples, for the
 * operations of lib/chain/codec/families/money.ts.
 *
 * Lanes: all seven wait in the everyday lanes (wallet-api.js LANES names
 * none of them).
 *
 * Vectors: the fee sponsor pair's, from the 6529 validator's
 * `crates/chain-tx/vectors/spec/vectors-sponsor.json` at commit 0d5bd14f
 * (sha256 9a4814d342634fd8aeab2f757bf2ab62c58922b43b7de727489503810c3b77b0),
 * `eip712`: each body's encodeType, its primary type's hash and its
 * body's. The escrow operations bring none: the validator pins their body
 * types alone (chain-tx `escrow.rs` `the_eip712_types`), with no hash, and
 * __tests__/lib/chain-money/ops.test.ts holds the codec to those.
 *
 * Examples: none. No money operation is a form by case or by action, or
 * at a later version than 1, and the sponsor vectors' transactions carry
 * stand-in ids, not whole transactions.
 */

const FUNDER_IDENTITY: Hex = `0x${"6a".repeat(32)}`;
const PAYEE: Hex = "0x5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e5e";
const PAYEE_WORD: Hex = `0x${"00".repeat(12)}${"5e".repeat(20)}`;
const ESCROW: Hex = `0x${"e5".repeat(32)}`;
/** The network's currency, as a held payment's asset (made up). */
const CURRENCY: Hex = `0x${"c0".repeat(32)}`;
const ZERO32: Hex = `0x${"00".repeat(32)}`;
const ZERO_ADDRESS: Hex = `0x${"00".repeat(20)}`;

export const MONEY_FIXTURES: FamilyFixtures = {
  asks: [
    {
      op: "FEE_SPONSOR_SET",
      body: {
        beneficiaries: [
          { kind: 1, value: FUNDER_IDENTITY },
          { kind: 2, value: PAYEE_WORD },
        ],
        ops: [0x0901, 0x0b02],
        perActionCap: "10000000000000000",
        perBeneficiaryCap: "0",
        totalCap: "100000000000000000",
        perBeneficiaryDayCap: "0",
        perBeneficiaryDayFailCap: "0",
        flags: 0,
        expiresAt: "1802592000000",
      },
      over: { principal: null },
    },
    {
      op: "FEE_SPONSOR_REVOKE",
      body: { allowanceId: `0x${"a1".repeat(32)}` },
      over: { principal: null },
    },
    {
      op: "ESCROW_CREATE",
      body: {
        template: 1,
        assetId: CURRENCY,
        target: "5000000000000000000",
        initialAmount: "5000000000000000000",
        controllerKind: 1,
        controller: FUNDER_IDENTITY,
        decisionId: ZERO32,
        resultTime: "0",
        deadline: "1802592000000",
        refundTo: ZERO_ADDRESS,
        payouts: [{ rank: 0, payee: PAYEE, amount: "5000000000000000000" }],
      },
      over: { principal: null },
    },
    {
      op: "ESCROW_FUND",
      body: { escrowId: ESCROW, amount: "1500000000000000000" },
      over: { principal: null },
    },
    { op: "ESCROW_RELEASE", body: { escrowId: ESCROW } },
    {
      op: "ESCROW_REFUND",
      body: { escrowId: ESCROW },
      over: { principal: null },
    },
    { op: "ESCROW_CANCEL", body: { escrowId: ESCROW } },
  ],
  lanes: {},
  vectors: {
    FEE_SPONSOR_SET: {
      bodyType:
        "FeeSponsorSetBody(Member[] beneficiaries,uint16[] ops,uint128 perActionCap," +
        "uint128 perBeneficiaryCap,uint128 totalCap,uint128 perBeneficiaryDayCap," +
        "uint128 perBeneficiaryDayFailCap,uint8 flags,uint64 expiresAt)" +
        "Member(uint8 kind,bytes32 value)",
      typeHash:
        "0xa092da2e345373ee9289bc215a464a2e45c0b33908048e0fcd31d6947e982279",
      bodyTypeHash:
        "0xcdf4d42b624f22151bed5c4508ba732a7371d60b4df8825b470827a7f7d428e2",
    },
    FEE_SPONSOR_REVOKE: {
      bodyType: "FeeSponsorRevokeBody(bytes32 allowanceId)",
      typeHash:
        "0x4b8c8b004983d521f868ffcd246240b1906c2934bf5dbe21dba9e1a8842dcb4d",
      bodyTypeHash:
        "0xc131860fa31f91638c41963acb110f1e722a687ea4b9bd79538efb7a26ee3c99",
    },
  },
  examples: {},
};
