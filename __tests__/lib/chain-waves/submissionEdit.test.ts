import {
  hashStruct as viemHashStruct,
  keccak256,
  stringToHex,
  type Hex,
} from "viem";
import { ChainCodecError, ChainResultCode } from "@/lib/chain/codec/errors";
import { encodeType, hashStruct, typeHash } from "@/lib/chain/codec/eip712";
import { primaryStruct } from "@/lib/chain/codec/envelope";
import { objectId } from "@/lib/chain/codec/ids";
import { OpType, SUBMISSION_EDIT } from "@/lib/chain/codec/ops";
import { checkBodyRules } from "@/lib/chain/codec/rules";
import { verifyDraft } from "@/lib/chain-identity/operation";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { createdEntryId, submissionEdit } from "@/lib/chain-waves/entryOps";
import {
  EDIT_CONTENT_CID,
  EDIT_MANIFEST_HASH,
  submissionEditDraft,
} from "./entryDraftFixture";
import { ENTRY, VOTER, WALLET } from "./wavesDraftFixture";

/**
 * SUBMISSION_EDIT (0x060C, rule version 17) as 6529chain design/chain-spec.md
 * at 5f8dd5d4 gives it ("Submission edits: rule version 17"), and its body
 * vector as design/chain-spec-reference/vectors-decisions.json there gives
 * it. At 8a2bc9f the section said rule version 16, with the same hashes. The
 * typed data this site signs must hash as the chain does: a renamed field, a
 * changed type or a swapped order makes a digest the chain won't take.
 */
const SPEC_ENCODE_TYPE =
  "SubmissionEdit(TxHeader header,SubmissionEditBody body)" +
  "SubmissionEditBody(bytes32 entryId,uint32 expectedVersion,bytes32 manifestHash,bytes contentCid)" +
  "TxHeader(uint32 ruleVersion,bytes32 principal,uint8 keyType,bytes32 keyId,bytes32 authRef," +
  "uint32 nonceLane,uint64 nonce,uint64 notBefore,uint64 expiresAt,uint64 ethRefNumber," +
  "bytes32 ethRefHash,uint8 feeMode,bytes32 sponsorRef,uint128 maxFee,uint64 maxWork,uint128 tipPerRU)";
const SPEC_TYPE_HASH: Hex =
  "0xb224e5cb3b463f16f27b65abde602c76d3e4953dbf2c1c2685be95f9757e4a65";
const SPEC_BODY_TYPE_HASH: Hex =
  "0x770adf4e03e14937cbc7615d415f1dc25ba6bb1ee3d76608b6cc47ba9807376b";
const VECTOR_BODY = {
  entryId: "0xc62456726b513df108e0d327e74592f0f25198106bea17a8ed9af736b9e3e0c8",
  expectedVersion: 1,
  manifestHash:
    "0x95ab204a75dc16e24242a1f32517413ecb23a4e643e73cc309b29ce3476187b0",
  contentCid:
    "0x01551220b2bc80c3a239d216e0aec6fa9635ebd7743da8d39e1f75ab3f4383f4b385586a",
} as const;
const VECTOR_BODY_HASH: Hex =
  "0xa4cf5b2096dc0c7436f23a4fbd13832aeec5e81b61283d58e51f2932c99beda5";

/** EIP-712's encodeType over a set of pinned types: primary, then the rest by name. */
function encodeTypeOf(
  types: Record<string, { name: string; type: string }[]>,
  primary: string
): string {
  const one = (name: string) =>
    `${name}(${(types[name] ?? []).map((field) => `${field.type} ${field.name}`).join(",")})`;
  return [
    one(primary),
    ...Object.keys(types)
      .filter((name) => name !== primary)
      .sort()
      .map(one),
  ].join("");
}

describe("SUBMISSION_EDIT's typed data, pinned to the spec", () => {
  it("pins the spec's type string and type hash for the typed data this site signs", () => {
    const types = pinnedTypes("SubmissionEdit");
    expect(types).not.toBeNull();
    const encoded = encodeTypeOf(types ?? {}, "SubmissionEdit");
    expect(encoded).toBe(SPEC_ENCODE_TYPE);
    expect(keccak256(stringToHex(encoded))).toBe(SPEC_TYPE_HASH);
    // The body references no other struct, so its type string is its own.
    const bodyType = encodeTypeOf(
      { SubmissionEditBody: types?.["SubmissionEditBody"] ?? [] },
      "SubmissionEditBody"
    );
    expect(keccak256(stringToHex(bodyType))).toBe(SPEC_BODY_TYPE_HASH);
    expect(encodeType(SUBMISSION_EDIT.body)).toBe(bodyType);
  });

  it("hashes the spec's body vector as the chain does, in the pinned types and in the codec", () => {
    const types = pinnedTypes("SubmissionEdit");
    expect(
      viemHashStruct({
        data: VECTOR_BODY,
        primaryType: "SubmissionEditBody",
        types: types ?? {},
      })
    ).toBe(VECTOR_BODY_HASH);
    expect(hashStruct(SUBMISSION_EDIT.body, VECTOR_BODY)).toBe(
      VECTOR_BODY_HASH
    );
  });

  it("gives the codec the same op: 0x060C, its type string and type hash", () => {
    expect(SUBMISSION_EDIT.opType).toBe(OpType.SUBMISSION_EDIT);
    expect(SUBMISSION_EDIT.opType).toBe(0x060c);
    expect(SUBMISSION_EDIT.opVersion).toBe(1);
    expect(encodeType(primaryStruct(SUBMISSION_EDIT))).toBe(SPEC_ENCODE_TYPE);
    expect(typeHash(primaryStruct(SUBMISSION_EDIT))).toBe(SPEC_TYPE_HASH);
  });
});

describe("SUBMISSION_EDIT's field rules (step 6, in field order)", () => {
  const ctx = { principal: VOTER, headerNotBefore: 1_764_000_000_000n };
  const ZERO: Hex = `0x${"00".repeat(32)}`;
  const refusal = (body: Record<string, unknown>) => {
    const error = checkBodyRules(
      SUBMISSION_EDIT,
      { ...VECTOR_BODY, ...body },
      ctx
    );
    return error instanceof ChainCodecError
      ? { code: error.code, field: Math.floor(error.detail / 0x10000) }
      : null;
  };

  it("takes the vector body", () => {
    expect(checkBodyRules(SUBMISSION_EDIT, VECTOR_BODY, ctx)).toBeNull();
  });

  it("refuses a zero entry, version 0, a zero manifest and a content that isn't a CID", () => {
    expect(refusal({ entryId: ZERO })).toEqual({
      code: ChainResultCode.FIELD_RULE,
      field: 1,
    });
    expect(refusal({ expectedVersion: 0 })).toEqual({
      code: ChainResultCode.FIELD_BOUND,
      field: 2,
    });
    expect(refusal({ manifestHash: ZERO })).toEqual({
      code: ChainResultCode.FIELD_RULE,
      field: 3,
    });
    expect(refusal({ contentCid: "0x" })).toEqual({
      code: ChainResultCode.BAD_CID,
      field: 4,
    });
  });
});

describe("submissionEdit", () => {
  const wallet = { kind: "wallet", address: WALLET } as const;

  it("builds SUBMISSION_EDIT as the chain drafts it, and the pinned types give its txId", () => {
    const op = submissionEdit(VOTER, wallet, {
      entryId: ENTRY.toUpperCase().replace("0X", "0x") as Hex,
      expectedVersion: 2,
      manifestHash: EDIT_MANIFEST_HASH,
      contentCid: EDIT_CONTENT_CID,
    });
    expect(op.primaryType).toBe("SubmissionEdit");
    expect(op.request).toEqual({
      opType: "SUBMISSION_EDIT",
      principal: VOTER,
      keyType: 1,
      signer: WALLET,
      body: {
        entryId: ENTRY,
        expectedVersion: 2,
        manifestHash: EDIT_MANIFEST_HASH,
        contentCid: EDIT_CONTENT_CID,
      },
    });
    expect(() =>
      verifyDraft(
        submissionEditDraft({ version: 2 }),
        op.request,
        op.primaryType
      )
    ).not.toThrow();
  });

  it("refuses a content that isn't a CID and a version out of range", () => {
    const input = {
      entryId: ENTRY,
      expectedVersion: 1,
      manifestHash: EDIT_MANIFEST_HASH,
      contentCid: EDIT_CONTENT_CID,
    };
    expect(() =>
      submissionEdit(VOTER, wallet, { ...input, contentCid: "0x1234" })
    ).toThrow(RangeError);
    expect(() =>
      submissionEdit(VOTER, wallet, { ...input, expectedVersion: 0 })
    ).toThrow(RangeError);
    expect(() =>
      submissionEdit(VOTER, wallet, { ...input, expectedVersion: 2 ** 32 })
    ).toThrow(RangeError);
  });

  it("names the new entry as a create does: ObjectId(txId, 0, ENTRY)", () => {
    const txId: Hex = `0x${"7e".repeat(32)}`;
    expect(createdEntryId(txId)).toBe(objectId(txId, 0, 0x0603));
  });
});
