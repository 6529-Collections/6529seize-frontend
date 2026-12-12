/**
 * @jest-environment node
 */
import { ASSET_VECTORS } from "@/__tests__/lib/chain/fixtures/assetVectors";
import {
  ASSET_CREATE_BODY,
  ASSET_OPERATIONS,
  AssetOpType,
  COLLECTION_CREATE_BODY,
  NFT_MINT_BODY,
  ORDER_CANCEL_BODY,
  ORDER_FILL_BODY,
  WORK_CREATE_BODY,
  type AssetOpName,
} from "@/lib/chain/codec/assetOps";
import { decodeCe, encodeCe, hexBytes, toHex } from "@/lib/chain/codec/ce";
import { encodeType, typeHash } from "@/lib/chain/codec/eip712";
import { ChainCodecError, ChainResultCode } from "@/lib/chain/codec/errors";
import { opCodeOf } from "@/lib/chain-transactions/opSchema";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The token, 6529 NFT and market bodies against the validator's vectors
 * (assetVectors.ts) and the chain's own GET /v1/ops copy: each code, the
 * primary type, the body's type string and hash, its CE bytes both ways,
 * and the CE maxima the validator's schema gives its strings and lists.
 */

const NAMES = Object.keys(ASSET_VECTORS) as AssetOpName[];
const opOf = (name: AssetOpName) => {
  const op = ASSET_OPERATIONS.find((o) => o.name === name);
  if (op === undefined) {
    throw new Error(`no operation ${name}`);
  }
  return op;
};

const { FIELD_BOUND, UNSORTED_SET } = ChainResultCode;

/** The code a CE write refuses with, or null when it writes. */
function refusalOf(run: () => unknown): number | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof ChainCodecError) {
      return error.code;
    }
    throw error;
  }
}

const hexOf = (n: number): `0x${string}` =>
  `0x${n.toString(16).padStart(64, "0")}`;

describe("the fourteen operations' codes and types", () => {
  it("are the fourteen the vectors give, once each, in code order", () => {
    expect(ASSET_OPERATIONS.map((op) => op.name)).toEqual([
      "ASSET_CREATE",
      "ASSET_MINT",
      "ASSET_BURN",
      "COLLECTION_CREATE",
      "WORK_CREATE",
      "NFT_MINT",
      "NFT_TRANSFER",
      "NFT_BURN",
      "ORDER_CREATE",
      "ORDER_CANCEL",
      "ORDER_FILL",
      "CREATOR_ACCEPT",
      "CLASS_ADD",
      "RECEIPT_ACCEPT",
    ]);
    expect([...NAMES].sort()).toEqual(
      ASSET_OPERATIONS.map((op) => op.name).sort()
    );
  });

  it.each(NAMES)(
    "%s has its code, opVersion 1 and its primary type",
    (name) => {
      const op = opOf(name);
      const vector = ASSET_VECTORS[name];
      expect(op.opType).toBe(vector.opType);
      expect(AssetOpType[name]).toBe(vector.opType);
      // The records' own table of the chain's codes agrees.
      expect(opCodeOf(name)).toBe(vector.opType);
      expect(op.opVersion).toBe(1);
      expect(op.primaryType).toBe(vector.primaryType);
    }
  );

  it.each(NAMES)("%s gives the vector's type string and hash", (name) => {
    const op = opOf(name);
    const vector = ASSET_VECTORS[name];
    expect(op.body.name).toBe(`${vector.primaryType}Body`);
    expect(encodeType(op.body)).toBe(vector.bodyType);
    expect(typeHash(op.body)).toBe(vector.bodyTypeHash);
  });

  it.each(NAMES)(
    "%s has the fields, in order, that GET /v1/ops lists for it",
    (name) => {
      const op = opOf(name);
      const row = CHAIN_OPS.find((r) => r.name === name);
      expect(row).toBeDefined();
      expect(row?.opType).toBe(op.opType);
      expect(row?.opVersion).toBe(op.opVersion);
      expect(row?.primaryType).toBe(op.primaryType);
      const listed = `${op.primaryType}Body(${(row?.body ?? [])
        .map((field) => `${field.type} ${field.name}`)
        .join(",")})`;
      expect(encodeType(op.body).startsWith(listed)).toBe(true);
    }
  );
});

describe("the fourteen bodies' CE bytes", () => {
  it.each(NAMES)("%s encodes the vector's body to its bytes", (name) => {
    const vector = ASSET_VECTORS[name];
    expect(toHex(encodeCe(opOf(name).body, vector.body as never))).toBe(
      vector.bytes
    );
  });

  it.each(NAMES)("%s decodes the vector's bytes to its body", (name) => {
    const vector = ASSET_VECTORS[name];
    expect(decodeCe(opOf(name).body, hexBytes(vector.bytes))).toEqual(
      vector.body
    );
  });

  it("writes a token's cap in its own base units, never scaled", () => {
    const body = {
      ...ASSET_VECTORS.ASSET_CREATE.body,
      decimals: 0,
      cap: 21n,
      initialSupply: 21n,
      supplyMode: 1,
    };
    // The symbol "MEME", then decimals 0 and the cap 21 in sixteen bytes.
    expect(toHex(encodeCe(ASSET_CREATE_BODY, body)).slice(2, 52)).toBe(
      `000000044d454d4500${"00".repeat(15)}15`
    );
  });
});

describe("the CE maxima, as the validator's schema gives them", () => {
  it("takes a symbol of 11 bytes and refuses one of 12", () => {
    const create = ASSET_VECTORS.ASSET_CREATE.body;
    const write = (symbol: string) =>
      refusalOf(() => encodeCe(ASSET_CREATE_BODY, { ...create, symbol }));
    expect(write("A".repeat(11))).toBeNull();
    expect(write("A".repeat(12))).toBe(FIELD_BOUND);
  });

  it("takes 32 bans, ascending, and refuses 33 or any out of order", () => {
    const collection = ASSET_VECTORS.COLLECTION_CREATE.body;
    const write = (bans: readonly number[]) =>
      refusalOf(() =>
        encodeCe(COLLECTION_CREATE_BODY, { ...collection, bans })
      );
    expect(write([...Array(32).keys()])).toBeNull();
    expect(write([...Array(33).keys()])).toBe(FIELD_BOUND);
    expect(write([9, 2])).toBe(UNSORTED_SET);
  });

  it("takes 64 creators and 32 shares a split, and no more", () => {
    const work = ASSET_VECTORS.WORK_CREATE.body;
    const share = work.primarySplit[0];
    const creators = (count: number) => [...Array(count).keys()].map(hexOf);
    const write = (fields: Readonly<Record<string, unknown>>) =>
      refusalOf(() =>
        encodeCe(WORK_CREATE_BODY, { ...work, ...fields } as never)
      );
    expect(write({ creators: creators(64) })).toBeNull();
    expect(write({ creators: creators(65) })).toBe(FIELD_BOUND);
    expect(write({ resaleSplit: Array(32).fill(share) })).toBeNull();
    expect(write({ resaleSplit: Array(33).fill(share) })).toBe(FIELD_BOUND);
  });

  it("takes 16 mint entries and no more", () => {
    const mint = ASSET_VECTORS.NFT_MINT.body;
    const write = (count: number) =>
      refusalOf(() =>
        encodeCe(NFT_MINT_BODY, {
          ...mint,
          mints: Array(count).fill(mint.mints[0]),
        })
      );
    expect(write(16)).toBeNull();
    expect(write(17)).toBe(FIELD_BOUND);
  });

  it("takes 16 orders to cancel and no more", () => {
    const write = (count: number) =>
      refusalOf(() =>
        encodeCe(ORDER_CANCEL_BODY, {
          orders: [...Array(count).keys()].map((i) => ({
            form: 1,
            ref: hexOf(i + 1),
            startMs: 0n,
            expiresMs: 0n,
          })),
        })
      );
    expect(write(16)).toBeNull();
    expect(write(17)).toBe(FIELD_BOUND);
  });

  it("takes a fill's 15 co-signatures of 65 bytes and a signed listing of 386 bytes, and no more", () => {
    const fill = ASSET_VECTORS.ORDER_FILL.body;
    const sig = (size: number) => `0x${"ab".repeat(size)}`;
    const write = (fields: Readonly<Record<string, unknown>>) =>
      refusalOf(() =>
        encodeCe(ORDER_FILL_BODY, { ...fill, ...fields } as never)
      );
    expect(write({ coSigs: Array(15).fill(sig(65)) })).toBeNull();
    expect(write({ coSigs: Array(16).fill(sig(65)) })).toBe(FIELD_BOUND);
    expect(write({ coSigs: [sig(66)] })).toBe(FIELD_BOUND);
    expect(write({ signed: sig(386) })).toBeNull();
    expect(write({ signed: sig(387) })).toBe(FIELD_BOUND);
  });
});
