/**
 * @jest-environment node
 */
import { hashStruct as viemHashStruct, keccak256, type Hex } from "viem";

import {
  PTDH_BODY_TYPES,
  PTDH_DECODE,
  PTDH_GRANT_IN_SESSION_GRANT,
  PTDH_SCOPE_ENCODINGS,
  PTDH_STEP6,
  PTDH_STEP6_RULES,
  type Step6Vector,
} from "@/__tests__/lib/chain-ptdh/fixtures/ptdhVectors";
import { decodeCe, encodeCe, hexBytes, toHex } from "@/lib/chain/codec/ce";
import { encodeType, hashStruct, typeHash } from "@/lib/chain/codec/eip712";
import { ChainCodecError, ChainResultCode } from "@/lib/chain/codec/errors";
import {
  CAPABILITY_GRANT,
  findOperation,
  GRANT_SCOPE,
  OpType,
  PTDH_GRANT,
  PTDH_GRANT_BODY,
  PTDH_REVOKE,
  PTDH_REVOKE_BODY,
  type PtdhGrantBody,
} from "@/lib/chain/codec/ops";
import {
  ASSET_6529_ID,
  checkBodyRules,
  PTDH_PARAMS,
} from "@/lib/chain/codec/rules";
import type { StructType } from "@/lib/chain/codec/schema";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { grantScopeId } from "@/lib/chain-ptdh/ops";

/**
 * PTDH_GRANT (0x0801) and PTDH_REVOKE (0x0802) in the chain codec, against
 * the validator's proxy TDH vectors (ptdhVectors.ts): the body types and
 * type hashes, GrantScope's CE and scopeId, the lists' CE maxima, and
 * step 6's result for each body the vectors give.
 */

const SCHEMAS: Readonly<Record<string, StructType>> = {
  GrantScope: GRANT_SCOPE,
  PtdhGrantBody: PTDH_GRANT_BODY,
  PtdhRevokeBody: PTDH_REVOKE_BODY,
};

const ctx = { principal: `0x${"11".repeat(32)}` as Hex, headerNotBefore: 0n };

/** `[code, detail]` as the vectors write a result; `[0, 0]` for none. */
function resultOf(
  run: () => ChainCodecError | null | void
): readonly [number, number] {
  try {
    const problem = run();
    return problem ? [problem.code, problem.detail] : [0, 0];
  } catch (error) {
    if (error instanceof ChainCodecError) {
      return [error.code, error.detail];
    }
    throw error;
  }
}

const GRANT_VALID = PTDH_STEP6.find((row) => row.name === "grant valid");

/** A row's body as the codec holds it: a scope row's scope in the valid grant. */
function bodyOf(row: Step6Vector): unknown {
  if (row.op === "PTDH_REVOKE") {
    return { grantIds: row.body?.grantIds ?? [] };
  }
  const base = GRANT_VALID?.body;
  const body = row.body ?? { ...base, scope: row.scope };
  return {
    scope: body.scope,
    endDay: body.endDay ?? 0,
    grantees: body.grantees ?? [],
    amounts: (body.amounts ?? []).map(BigInt),
  };
}

describe("PTDH_GRANT and PTDH_REVOKE as the schema registry has them", () => {
  it("are 0x0801 and 0x0802 at opVersion 1, which the codec finds", () => {
    expect([PTDH_GRANT.opType, PTDH_REVOKE.opType]).toEqual([0x0801, 0x0802]);
    expect([OpType.PTDH_GRANT, OpType.PTDH_REVOKE]).toEqual([0x0801, 0x0802]);
    expect(findOperation(0x0801, 1)).toBe(PTDH_GRANT);
    expect(findOperation(0x0802, 1)).toBe(PTDH_REVOKE);
    expect([PTDH_GRANT.primaryType, PTDH_REVOKE.primaryType]).toEqual([
      "PtdhGrant",
      "PtdhRevoke",
    ]);
  });

  it("give the vectors' body types and type hashes", () => {
    expect(encodeType(PTDH_GRANT.body)).toBe(
      PTDH_BODY_TYPES.PtdhGrantBody.encodeType
    );
    expect(typeHash(PTDH_GRANT.body)).toBe(
      PTDH_BODY_TYPES.PtdhGrantBody.typeHash
    );
    expect(encodeType(PTDH_REVOKE.body)).toBe(
      PTDH_BODY_TYPES.PtdhRevokeBody.encodeType
    );
    expect(typeHash(PTDH_REVOKE.body)).toBe(
      PTDH_BODY_TYPES.PtdhRevokeBody.typeHash
    );
  });

  it("hash a body as viem does over the pinned types", () => {
    const body = bodyOf(
      PTDH_STEP6.find(
        (row) => row.name === "grant an amount each"
      ) as Step6Vector
    );
    const types = pinnedTypes("PtdhGrant") ?? {};
    expect(hashStruct(PTDH_GRANT_BODY, body)).toBe(
      viemHashStruct({
        data: body as Record<string, unknown>,
        primaryType: "PtdhGrantBody",
        types,
      })
    );
    const revoke = {
      grantIds: [`0x${"0a".repeat(32)}`, `0x${"0b".repeat(32)}`],
    };
    expect(hashStruct(PTDH_REVOKE_BODY, revoke)).toBe(
      viemHashStruct({
        data: revoke,
        primaryType: "PtdhRevokeBody",
        types: pinnedTypes("PtdhRevoke") ?? {},
      })
    );
  });

  it("round-trip a grant and a revoke through CE", () => {
    const grant = bodyOf(GRANT_VALID as Step6Vector) as PtdhGrantBody;
    expect(decodeCe(PTDH_GRANT_BODY, encodeCe(PTDH_GRANT_BODY, grant))).toEqual(
      grant
    );
    const revoke = { grantIds: [`0x${"0a".repeat(32)}` as Hex] };
    expect(
      decodeCe(PTDH_REVOKE_BODY, encodeCe(PTDH_REVOKE_BODY, revoke))
    ).toEqual(revoke);
  });
});

describe("GrantScope's CE bytes, CE hash and scopeId (ptdhScope.encodings)", () => {
  it.each(PTDH_SCOPE_ENCODINGS.map((vector) => [vector.name, vector] as const))(
    "%s",
    (_name, vector) => {
      const ce = encodeCe(GRANT_SCOPE, vector.scope);
      expect(toHex(ce)).toBe(vector.ce);
      expect(keccak256(ce)).toBe(vector.ceHash);
      expect(grantScopeId(vector.scope)).toBe(vector.scopeId);
      expect(decodeCe(GRANT_SCOPE, hexBytes(vector.ce))).toEqual(vector.scope);
    }
  );
});

describe("the lists' CE maxima (ptdhLists.decode)", () => {
  it.each(PTDH_DECODE.map((vector) => [vector.name, vector] as const))(
    "%s",
    (_name, vector) => {
      const schema = SCHEMAS[vector.schema] as StructType;
      expect(
        resultOf(() => void decodeCe(schema, hexBytes(vector.ce)))
      ).toEqual(vector.result);
    }
  );

  it("decodes 128 grantees, which step 6 then refuses past maxGranteesPerTx", () => {
    const vector = PTDH_DECODE.find((row) => row.name.endsWith("128 entries"));
    const body = decodeCe(PTDH_GRANT_BODY, hexBytes(vector?.ce ?? "0x"));
    expect(body.grantees).toHaveLength(128);
    expect(resultOf(() => checkBodyRules(PTDH_GRANT, body, ctx))).toEqual([
      ChainResultCode.FIELD_BOUND,
      3 << 16,
    ]);
  });
});

describe("step 6 (ptdhScope.step6)", () => {
  const ours = {
    maxScopeItems: PTDH_PARAMS.MAX_SCOPE_ITEMS,
    maxGranteesPerTx: PTDH_PARAMS.MAX_GRANTEES_PER_TX,
    maxRevokesPerTx: PTDH_PARAMS.MAX_REVOKES_PER_TX,
    minGrantAmount: Number(PTDH_PARAMS.MIN_GRANT_AMOUNT),
  };
  // A row run under another maxRevokesPerTx than rule version 10's needs
  // Params this client doesn't take; it is named here, not run.
  const runs = PTDH_STEP6.filter(
    (row) =>
      row.rules === undefined ||
      row.rules.maxRevokesPerTx === ours.maxRevokesPerTx
  );

  it("runs under the Params the vectors use, and leaves out only the row under other Params", () => {
    expect(PTDH_STEP6_RULES).toMatchObject(ours);
    expect(
      PTDH_STEP6.filter((row) => !runs.includes(row)).map((row) => row.name)
    ).toEqual(["revoke five past an entry's maxRevokesPerTx of 4"]);
  });

  it.each(runs.map((row) => [row.name, row] as const))("%s", (_name, row) => {
    const op = row.op === "PTDH_GRANT" ? PTDH_GRANT : PTDH_REVOKE;
    expect(resultOf(() => checkBodyRules(op, bodyOf(row), ctx))).toEqual(
      row.result
    );
  });
});

describe("a session key's grant (ptdhSigners.capabilityGrant)", () => {
  const row = PTDH_GRANT_IN_SESSION_GRANT;
  const grantCtx = { ...ctx, headerNotBefore: row.headerNotBefore };

  it("refuses PTDH_GRANT among its operations, as the row named 0x0801 has it", () => {
    expect(
      resultOf(() => checkBodyRules(CAPABILITY_GRANT, row.body, grantCtx))
    ).toEqual(row.result);
  });

  // The row's FEE budget is in the vectors' currency asset; this client's
  // grant rules take $6529's, so the budget here is in that.
  it("takes PTDH_REVOKE in its place", () => {
    const budgets = row.body.budgets.map((budget) => ({
      ...budget,
      assetId: ASSET_6529_ID,
    }));
    const body = { ...row.body, ops: [0x0102, 0x0802], budgets };
    expect(
      resultOf(() => checkBodyRules(CAPABILITY_GRANT, body, grantCtx))
    ).toEqual([0, 0]);
  });
});
