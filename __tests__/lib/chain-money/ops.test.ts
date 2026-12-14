/**
 * @jest-environment node
 */
import { encodeCe } from "@/lib/chain/codec/ce";
import { encodeType, typeHash } from "@/lib/chain/codec/eip712";
import { TX_HEADER } from "@/lib/chain/codec/envelope";
import { struct, type CeType } from "@/lib/chain/codec/schema";
import {
  FEE_SPONSOR_SET_BODY,
  MONEY_OPERATIONS,
  type MoneyOpName,
  type MoneyOperation,
} from "@/lib/chain-money/ops";
import { opCodeOf } from "@/lib/chain-transactions/opSchema";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The money operations' bodies against the 6529 validator's own, at
 * release 0.31.12 (commit 0d5bd14f):
 *
 * - `crates/chain-tx/vectors/spec/vectors-sponsor.json` (sha256
 *   9a4814d342634fd8aeab2f757bf2ab62c58922b43b7de727489503810c3b77b0):
 *   `eip712`, the type hash of FeeSponsorSet, FeeSponsorRevoke, their
 *   bodies and Member.
 * - `crates/chain-tx/vectors/spec/chain-spec-vectors.json` (sha256
 *   f2444b2ef9237e6679e0b9be1a06798dcd89ce82a6f98ce03c62ce1a1cf3097d):
 *   section 1 `awardDelivery.types`, the primary type hash of
 *   AwardDeliverySet and AwardClaim (`chain_spec_vectors.rs`
 *   award_delivery_types hashes the primary type).
 * - `crates/chain-tx/src/holds/tests.rs` (sha256
 *   816b7a30fcd67eec5a6c5b621a5f60652e4ef66e0edb53df1e28a142005dee42):
 *   the type hash of PaymentHold.
 * - `crates/chain-tx/src/escrow.rs` (sha256
 *   c9b2639a4e76d8a695ba9320a767013168042d2b9ab6244cb665925c109b5e3f):
 *   `the_eip712_types`, each escrow body's encoded type (it pins no hash).
 */

const TYPE_HASHES: Partial<Record<string, `0x${string}`>> = {
  FeeSponsorSet:
    "0xa092da2e345373ee9289bc215a464a2e45c0b33908048e0fcd31d6947e982279",
  FeeSponsorRevoke:
    "0x4b8c8b004983d521f868ffcd246240b1906c2934bf5dbe21dba9e1a8842dcb4d",
  PaymentHold:
    "0x5fefca157f4eb4aa6af50a0a4cc557779703d2700911882a5bb87652fb4a57b7",
  AwardDeliverySet:
    "0xf6716c9c7f767391c51dcd9f72e4b1c59883b69564b774350a7e8372db1f3c83",
  AwardClaim:
    "0x9676b64d120370b23313bb1b515978943d79c05958052ac42d8bc3b2d06bbf8f",
};

const BODY_TYPE_HASHES: Partial<Record<string, `0x${string}`>> = {
  FeeSponsorSetBody:
    "0xcdf4d42b624f22151bed5c4508ba732a7371d60b4df8825b470827a7f7d428e2",
  FeeSponsorRevokeBody:
    "0xc131860fa31f91638c41963acb110f1e722a687ea4b9bd79538efb7a26ee3c99",
};

const MEMBER_TYPE_HASH =
  "0xeac60bc23ed4d7b05da6d7197448052dfc1741075dd6ced0dc63c49456b450c5";

const ESCROW_BODY_TYPES: Partial<Record<MoneyOpName, string>> = {
  ESCROW_CREATE:
    "EscrowCreateBody(uint16 template,bytes32 assetId,uint128 target,uint128 initialAmount," +
    "uint8 controllerKind,bytes32 controller,bytes32 decisionId,uint64 resultTime,uint64 deadline," +
    "address refundTo,EscrowPayout[] payouts)EscrowPayout(uint8 rank,address payee,uint128 amount)",
  ESCROW_FUND: "EscrowFundBody(bytes32 escrowId,uint128 amount)",
  ESCROW_RELEASE: "EscrowReleaseBody(bytes32 escrowId)",
  ESCROW_REFUND: "EscrowRefundBody(bytes32 escrowId)",
  ESCROW_CANCEL: "EscrowCancelBody(bytes32 escrowId)",
};

function eip712Of(type: CeType): string {
  switch (type.kind) {
    case "uint":
      return `uint${type.bits}`;
    case "bytesN":
      return `bytes${type.size}`;
    case "list":
    case "set":
      return `${eip712Of(type.item)}[]`;
    case "struct":
      return type.name;
    default:
      return type.kind;
  }
}

const primaryOf = (op: MoneyOperation) =>
  struct(op.primaryType, [
    ["header", TX_HEADER],
    ["body", op.body],
  ]);

const ops = Object.entries(MONEY_OPERATIONS) as [MoneyOpName, MoneyOperation][];

describe("the money operations' bodies", () => {
  it.each(ops)("%s: has the chain's code, type and fields", (name, op) => {
    expect(op.name).toBe(name);
    expect(opCodeOf(name)).toBe(op.opType);
    const row = CHAIN_OPS.find(
      (r) => r.opType === op.opType && r.opVersion === op.opVersion
    );
    expect(row?.name).toBe(name);
    expect(row?.primaryType).toBe(op.primaryType);
    expect(op.body.name).toBe(`${op.primaryType}Body`);
    expect(
      op.body.fields.map(([field, type]) => ({
        name: field,
        type: eip712Of(type),
      }))
    ).toEqual(row?.body);
  });

  it.each(ops.filter(([, op]) => TYPE_HASHES[op.primaryType]))(
    "%s: has the validator's type hash",
    (_, op) => {
      expect(typeHash(primaryOf(op))).toBe(TYPE_HASHES[op.primaryType]);
    }
  );

  it("hashes the sponsor bodies and their member as the validator does", () => {
    for (const op of [
      MONEY_OPERATIONS.FEE_SPONSOR_SET,
      MONEY_OPERATIONS.FEE_SPONSOR_REVOKE,
    ]) {
      expect(typeHash(op.body)).toBe(BODY_TYPE_HASHES[op.body.name]);
    }
    const member = FEE_SPONSOR_SET_BODY.fields[0][1];
    expect(member.kind === "set" && typeHash(member.item as never)).toBe(
      MEMBER_TYPE_HASH
    );
  });

  it.each(Object.entries(ESCROW_BODY_TYPES))(
    "%s: writes the validator's escrow body type",
    (name, want) => {
      expect(encodeType(MONEY_OPERATIONS[name as MoneyOpName].body)).toBe(want);
    }
  );

  it("writes a sponsorship's lists only in the chain's set order", () => {
    const body = {
      beneficiaries: [
        { kind: 1, value: `0x${"02".repeat(32)}` as const },
        { kind: 2, value: `0x${"00".repeat(12)}${"01".repeat(20)}` as const },
      ],
      ops: [0x0102, 0x0601],
      perActionCap: 1n,
      perBeneficiaryCap: 0n,
      totalCap: 10n,
      perBeneficiaryDayCap: 0n,
      perBeneficiaryDayFailCap: 0n,
      flags: 0,
      expiresAt: 1_800_000_000_000n,
    };
    expect(() => encodeCe(FEE_SPONSOR_SET_BODY, body)).not.toThrow();
    expect(() =>
      encodeCe(FEE_SPONSOR_SET_BODY, { ...body, ops: [0x0601, 0x0102] })
    ).toThrow();
    expect(() =>
      encodeCe(FEE_SPONSOR_SET_BODY, {
        ...body,
        beneficiaries: [...body.beneficiaries].reverse(),
      })
    ).toThrow();
  });
});
