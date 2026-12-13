/**
 * @jest-environment node
 */
import VECTORS from "@/__tests__/lib/chain-transactions/fixtures/proposalTypeVectors.json";
import { decodeCe, encodeCe, toHex } from "@/lib/chain/codec/ce";
import { encodeType, typeHash } from "@/lib/chain/codec/eip712";
import { TX_HEADER } from "@/lib/chain/codec/envelope";
import type { StructType } from "@/lib/chain/codec/schema";
import { struct } from "@/lib/chain/codec/schema";
import type { SharedOperation } from "@/lib/chain/codec/sharedOps";
import {
  POLICY_SET_1,
  PROPOSAL_ACT,
  PROPOSAL_APPROVE_3,
  PROPOSAL_CREATE_2,
  PROPOSAL_EXECUTE_3,
  PROPOSAL_PAIRS,
  proposalPairOf,
  RECOVERY_START_1,
  SHARED_CREATE,
} from "@/lib/chain/codec/sharedOps";
import { CANCEL_KIND, POLICY_CANCEL } from "@/lib/chain/codec/walletOps";
import type { WalletOperation } from "@/lib/chain/codec/walletOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The bodies of a shared wallet's operations are the validator's: the same
 * types and type hashes as its proposal-action vectors list, and the same
 * fields, and forms, as GET /v1/ops serves. The chain names each body type
 * `<primaryType>Body`, and the type hash carries that name, so each name is
 * checked too: SHARED_CREATE's has no vector to pin it.
 */

/** `<Op>(TxHeader header,<Op>Body body)`. */
const primaryOf = (op: SharedOperation | WalletOperation) =>
  struct(op.primaryType, [
    ["header", TX_HEADER],
    ["body", op.body],
  ]);

const PAIRS = Object.keys(PROPOSAL_PAIRS) as (keyof typeof PROPOSAL_PAIRS)[];

/** Each type the vectors list, as a struct built here. */
const BUILT = new Map<string, StructType>([
  ["PolicySet", primaryOf(POLICY_SET_1)],
  ["RecoveryStart", primaryOf(RECOVERY_START_1)],
  ["PolicyCancel", primaryOf(POLICY_CANCEL)],
  ["ProposalExecute3", primaryOf(PROPOSAL_EXECUTE_3)],
  ["ProposalExecute3Body", PROPOSAL_EXECUTE_3.body],
  ...PAIRS.flatMap((name): [string, StructType][] => [
    [`ProposalCreate2${name}`, primaryOf(PROPOSAL_CREATE_2[name])],
    [`ProposalCreate2${name}Body`, PROPOSAL_CREATE_2[name].body],
    [`ProposalApprove3${name}`, primaryOf(PROPOSAL_APPROVE_3[name])],
    [`ProposalApprove3${name}Body`, PROPOSAL_APPROVE_3[name].body],
  ]),
]);

/**
 * The bearer approvals of opVersion 1, which a member's own answer at
 * opVersion 3 takes the place of: not built here.
 */
const NOT_BUILT = [
  "ApprovePolicySet",
  "ApproveRecoveryStart",
  "ApprovePolicyCancel",
];

describe("a shared wallet's bodies", () => {
  it("covers every type the vectors list, but opVersion 1's bearer approvals", () => {
    expect(VECTORS.types).toHaveLength(24);
    expect(
      VECTORS.types.map((t) => t.type).filter((name) => !BUILT.has(name))
    ).toEqual(NOT_BUILT);
  });

  it.each(VECTORS.types.filter((t) => BUILT.has(t.type)))(
    "$type has the validator's type and type hash",
    (vector) => {
      const built = BUILT.get(vector.type) as StructType;
      expect(encodeType(built)).toBe(vector.encodeType);
      expect(typeHash(built)).toBe(vector.typeHash);
    }
  );

  it.each([
    ["SHARED_CREATE", SHARED_CREATE],
    ["POLICY_SET", POLICY_SET_1],
    ["RECOVERY_START", RECOVERY_START_1],
    ["PROPOSAL_EXECUTE", PROPOSAL_EXECUTE_3],
  ] as const)("%s has the fields the chain lists, in order", (name, op) => {
    const row = CHAIN_OPS.find(
      (r) => r.opType === op.opType && r.opVersion === op.opVersion
    );
    expect(row?.name).toBe(name);
    expect(row?.primaryType).toBe(op.primaryType);
    const bodyType = `${op.primaryType}Body`;
    expect(op.body.name).toBe(bodyType);
    const fields = (row?.body ?? []).map((f) => `${f.type} ${f.name}`);
    expect(encodeType(op.body)).toMatch(
      new RegExp(
        `^${bodyType}\\(${fields.join(",").replace(/[[\]]/g, "\\$&")}\\)`
      )
    );
  });

  it.each([
    ["PROPOSAL_CREATE", PROPOSAL_CREATE_2],
    ["PROPOSAL_APPROVE", PROPOSAL_APPROVE_3],
  ] as const)("%s has one form per action the chain lists", (name, forms) => {
    const first = forms.Transfer;
    const row = CHAIN_OPS.find(
      (r) => r.opType === first.opType && r.opVersion === first.opVersion
    );
    expect(row?.name).toBe(name);
    expect(row?.variant?.caseType).toBe("pair");
    const cases = row?.variant?.cases ?? [];
    expect(cases).toHaveLength(PAIRS.length);
    for (const c of cases) {
      const pair = "opType" in c ? proposalPairOf(c.opType, c.opVersion) : null;
      expect(pair).not.toBeNull();
      const op = forms[pair ?? "Transfer"];
      expect(op.primaryType).toBe(c.primaryType);
      const bodyType = `${c.primaryType}Body`;
      expect(op.body.name).toBe(bodyType);
      const fields = c.body.map((f) => `${f.type} ${f.name}`);
      expect(encodeType(op.body)).toMatch(
        new RegExp(
          `^${bodyType}\\(${fields.join(",").replace(/[[\]]/g, "\\$&")}\\)`
        )
      );
    }
  });

  it("finds a form by its action's opType and opVersion, and none for others", () => {
    expect(proposalPairOf(0x0901, 1)).toBe("Transfer");
    expect(proposalPairOf(0x0105, 1)).toBe("PolicySet");
    expect(proposalPairOf(0x0106, 1)).toBe("RecoveryStart");
    expect(proposalPairOf(0x010b, 1)).toBe("PolicyCancel");
    expect(proposalPairOf(0x0105, 2)).toBeNull();
    expect(proposalPairOf(0x0140, 1)).toBeNull();
  });

  it("writes an answer to a proposal, and reads it back", () => {
    const id: `0x${string}` = `0x${"d0".repeat(32)}`;
    const account: `0x${string}` = `0x${"5a".repeat(32)}`;
    const body = {
      proposalId: id,
      account,
      opType: 0x010b,
      opVersion: 1,
      action: {
        kind: CANCEL_KIND.WEAKENING,
        proposalId: `0x${"00".repeat(32)}`,
      },
      expiresAt: 1_797_209_600_000n,
      act: PROPOSAL_ACT.APPROVE,
    } as const;
    const op = PROPOSAL_APPROVE_3.PolicyCancel;
    const bytes = encodeCe(op.body, body);
    expect(toHex(bytes)).toBe(
      `0x${"d0".repeat(32)}${"5a".repeat(32)}010b0001` +
        `01${"00".repeat(32)}000001a2720a300001`
    );
    expect(decodeCe(op.body, bytes)).toEqual(body);
    const execute = { proposalId: id, opType: 0x010b, opVersion: 1 } as const;
    const out = encodeCe(PROPOSAL_EXECUTE_3.body, execute);
    expect(toHex(out)).toBe(`0x${"d0".repeat(32)}010b0001`);
    expect(decodeCe(PROPOSAL_EXECUTE_3.body, out)).toEqual(execute);
  });
});
