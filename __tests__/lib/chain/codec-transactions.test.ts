/**
 * @jest-environment node
 */
import { hashTypedData, type Hex } from "viem";

import {
  CLAIM_REFUSALS,
  PENDING_CLAIM_TYPES,
  pendingIdOf,
  SHARED_PENDING_CLAIM,
  T4_BALANCE_TRANSFER,
} from "@/__tests__/lib/chain-transactions/fixtures/transferVectors";
import { decodeCe, encodeCe, hexBytes, toHex } from "@/lib/chain/codec/ce";
import { encodeType, typeHash } from "@/lib/chain/codec/eip712";
import {
  decodeSignedTx,
  encodeSignedTx,
  primaryStruct,
  txDigests,
} from "@/lib/chain/codec/envelope";
import { ChainCodecError } from "@/lib/chain/codec/errors";
import {
  BALANCE_TRANSFER,
  BALANCE_TRANSFER_BODY,
  findOperation,
  OpType,
  PENDING_CLAIM,
  PENDING_CLAIM_BODY,
  RECIPIENT_KIND,
  type BalanceTransferBody,
} from "@/lib/chain/codec/ops";
import { checkBodyRules, TRANSFER_PARAMS } from "@/lib/chain/codec/rules";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";

/**
 * BALANCE_TRANSFER (0x0901) and PENDING_CLAIM (0x0903) in the chain codec,
 * against the validator's vectors (transferVectors.ts): the type strings
 * and hashes, a signed transfer's bytes and txId, a signed claim's bytes,
 * and step 6's result for each claim body the ledger vectors refuse.
 */

const ctx = { principal: `0x${"00".repeat(32)}` as Hex, headerNotBefore: 0n };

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

/** The CE bytes of a claim body of `ids`, written by hand: a set may be unsorted here. */
function claimBytes(ids: readonly Hex[]): Uint8Array {
  const count = ids.length.toString(16).padStart(8, "0");
  return hexBytes(`0x${count}${ids.map((id) => id.slice(2)).join("")}`);
}

const ADDRESS_WORD: Hex = `0x000000000000000000000000${"ab".repeat(20)}`;

const transfer = (
  fields: Partial<BalanceTransferBody>
): BalanceTransferBody => ({
  assetId: `0x${"80".repeat(32)}`,
  amount: 10n ** 18n,
  recipientKind: RECIPIENT_KIND.ADDRESS,
  recipient: ADDRESS_WORD,
  // An optional's zero value is "absent" (P28 2.6).
  memo: `0x${"00".repeat(32)}`,
  ...fields,
});

describe("BALANCE_TRANSFER and PENDING_CLAIM as the schema registry has them", () => {
  it("are 0x0901 and 0x0903 at opVersion 1, which the codec finds", () => {
    expect([OpType.BALANCE_TRANSFER, OpType.PENDING_CLAIM]).toEqual([
      0x0901, 0x0903,
    ]);
    expect(findOperation(0x0901, 1)).toBe(BALANCE_TRANSFER);
    expect(findOperation(0x0903, 1)).toBe(PENDING_CLAIM);
    expect([BALANCE_TRANSFER.primaryType, PENDING_CLAIM.primaryType]).toEqual([
      "BalanceTransfer",
      "PendingClaim",
    ]);
  });

  it("give the vectors' type strings and type hashes", () => {
    expect(encodeType(primaryStruct(BALANCE_TRANSFER))).toBe(
      T4_BALANCE_TRANSFER.encodeType
    );
    expect(typeHash(primaryStruct(BALANCE_TRANSFER))).toBe(
      T4_BALANCE_TRANSFER.typeHash
    );
    expect(encodeType(PENDING_CLAIM_BODY)).toBe(PENDING_CLAIM_TYPES.bodyType);
    expect(typeHash(primaryStruct(PENDING_CLAIM))).toBe(
      PENDING_CLAIM_TYPES.typeHash
    );
  });

  it("pin the same body types this site signs", () => {
    const struct = (types: ReturnType<typeof pinnedTypes>, name: string) =>
      `${name}(${(types?.[name] ?? []).map((f) => `${f.type} ${f.name}`).join(",")})`;
    expect(struct(pinnedTypes("PendingClaim"), "PendingClaimBody")).toBe(
      encodeType(PENDING_CLAIM_BODY)
    );
    expect(struct(pinnedTypes("BalanceTransfer"), "BalanceTransferBody")).toBe(
      encodeType(BALANCE_TRANSFER_BODY)
    );
  });
});

describe("T4, a signed transfer to an address", () => {
  const decoded = decodeSignedTx(hexBytes(T4_BALANCE_TRANSFER.signedTx));

  it("decodes as BALANCE_TRANSFER with the vector's txId and size", () => {
    expect(decoded.tx.op).toBe(BALANCE_TRANSFER);
    expect(decoded.txId).toBe(T4_BALANCE_TRANSFER.txId);
    expect(decoded.size).toBe(T4_BALANCE_TRANSFER.size);
    const body = decoded.tx.body as BalanceTransferBody;
    expect(body.recipientKind).toBe(RECIPIENT_KIND.ADDRESS);
    expect(toHex(encodeCe(BALANCE_TRANSFER_BODY, body))).toBe(
      T4_BALANCE_TRANSFER.ceBody
    );
  });

  it("encodes back to the same bytes", () => {
    expect(toHex(encodeSignedTx(decoded.tx))).toBe(
      T4_BALANCE_TRANSFER.signedTx
    );
  });

  it("has the txId viem gives over the pinned types", () => {
    const { header } = decoded.tx;
    const body = decoded.tx.body as BalanceTransferBody;
    expect(
      hashTypedData({
        domain: {
          name: "6529 Network",
          version: "1",
          salt: T4_BALANCE_TRANSFER.networkId,
        },
        types: pinnedTypes("BalanceTransfer") ?? {},
        primaryType: "BalanceTransfer",
        message: {
          header: header as unknown as Record<string, unknown>,
          body: { ...body },
        },
      })
    ).toBe(T4_BALANCE_TRANSFER.txId);
    expect(
      txDigests(T4_BALANCE_TRANSFER.networkId, header, BALANCE_TRANSFER, body)
        .txId
    ).toBe(T4_BALANCE_TRANSFER.txId);
  });

  it("passes step 6", () => {
    expect(checkBodyRules(BALANCE_TRANSFER, decoded.tx.body, ctx)).toBeNull();
  });
});

describe("a signed claim", () => {
  it("decodes as PENDING_CLAIM of its one id and encodes back", () => {
    const decoded = decodeSignedTx(hexBytes(SHARED_PENDING_CLAIM.signedTx));
    expect(decoded.tx.op).toBe(PENDING_CLAIM);
    expect(decoded.tx.body).toEqual({
      pendingIds: [SHARED_PENDING_CLAIM.pendingId],
    });
    expect(toHex(encodeSignedTx(decoded.tx))).toBe(
      SHARED_PENDING_CLAIM.signedTx
    );
    expect(checkBodyRules(PENDING_CLAIM, decoded.tx.body, ctx)).toBeNull();
  });
});

describe("PENDING_CLAIM's refusals in the ledger vectors", () => {
  it.each(CLAIM_REFUSALS.map((row) => [row.id, row] as const))(
    "%s",
    (_name, row) => {
      const ids = row.ids.map(pendingIdOf);
      const got = resultOf(() => {
        const body = decodeCe(PENDING_CLAIM_BODY, claimBytes(ids));
        return checkBodyRules(PENDING_CLAIM, body, ctx);
      });
      expect(got).toEqual(row.result);
    }
  );

  it("takes 16 ascending ids", () => {
    const ids = Array.from({ length: 16 }, (_, k) => pendingIdOf(k + 1));
    const body = decodeCe(PENDING_CLAIM_BODY, claimBytes(ids));
    expect(body.pendingIds).toHaveLength(16);
    expect(checkBodyRules(PENDING_CLAIM, body, ctx)).toBeNull();
  });

  it("can't be written unsorted or over 16", () => {
    expect(() =>
      encodeCe(PENDING_CLAIM_BODY, {
        pendingIds: [pendingIdOf(2), pendingIdOf(1)],
      })
    ).toThrow(ChainCodecError);
    expect(() =>
      encodeCe(PENDING_CLAIM_BODY, {
        pendingIds: Array.from({ length: 17 }, (_, k) => pendingIdOf(k + 1)),
      })
    ).toThrow(ChainCodecError);
  });
});

describe("BALANCE_TRANSFER's step 6", () => {
  it.each([
    ["an address recipient", transfer({}), [0, 0]],
    [
      "a principal recipient",
      transfer({ recipientKind: 1, recipient: `0x${"11".repeat(32)}` }),
      [0, 0],
    ],
    ["a memo", transfer({ memo: `0x${"22".repeat(32)}` }), [0, 0]],
    ["amount 0", transfer({ amount: 0n }), [0x0109, 2 << 16]],
    [
      "the most amount",
      transfer({ amount: TRANSFER_PARAMS.MAX_AMOUNT }),
      [0, 0],
    ],
    [
      "above the most",
      transfer({ amount: TRANSFER_PARAMS.MAX_AMOUNT + 1n }),
      [0x0109, 2 << 16],
    ],
    ["recipient kind 0", transfer({ recipientKind: 0 }), [0x010a, 3 << 16]],
    ["recipient kind 3", transfer({ recipientKind: 3 }), [0x010a, 3 << 16]],
    [
      "the zero address",
      transfer({ recipient: `0x${"00".repeat(32)}` }),
      [0x010d, 4 << 16],
    ],
    [
      "a word that isn't an address",
      transfer({ recipient: `0x${"11".repeat(32)}` }),
      [0x010d, 4 << 16],
    ],
    [
      "a zero principal",
      transfer({ recipientKind: 1, recipient: `0x${"00".repeat(32)}` }),
      [0x010d, 4 << 16],
    ],
  ] as const)("%s", (_name, body, result) => {
    expect(resultOf(() => checkBodyRules(BALANCE_TRANSFER, body, ctx))).toEqual(
      result
    );
  });
});
