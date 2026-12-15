/**
 * @jest-environment node
 */
import type { StructType } from "@/lib/chain/codec/schema";
import {
  encodeType,
  hashStruct,
  typedDataDigest,
  typeHash,
} from "@/lib/chain/codec/eip712";
import {
  TX_HEADER,
  txDomainSeparator,
  txHeader,
  type TxHeader,
} from "@/lib/chain/codec/envelope";
import { ChainCodecError } from "@/lib/chain/codec/errors";
import {
  AI_LIST_MAX,
  AI_OPERATIONS,
  aiBodyCe,
  aiPrimaryStruct,
  CHANNEL_CLAIM,
  CHANNEL_CLOSE_COOP,
  CHANNEL_OPEN,
  channelIdOf,
  channelStateKey,
  MODEL_REGISTER,
  MODEL_WITHDRAW,
  modelIdOf,
  PROVIDER_REGISTER,
  PROVIDER_UPDATE,
  SERVING_GRANT_OWN,
  SERVING_GRANT_POST,
  type AiOperation,
  type ModelRegisterBody,
} from "@/lib/chain-ai/ops";
import { CHAIN_OPS } from "@/tests/support/chainOps";

import {
  AI_DOMAIN_SEPARATOR,
  AI_NETWORK_ID,
  AI_VECTORS,
  CHANNEL_1,
  type AiVector,
} from "./fixtures/aiOpVectors";

const CASES: readonly (readonly [string, AiOperation, AiVector])[] = [
  ["MODEL_REGISTER", MODEL_REGISTER, AI_VECTORS.MODEL_REGISTER],
  ["MODEL_WITHDRAW", MODEL_WITHDRAW, AI_VECTORS.MODEL_WITHDRAW],
  ["PROVIDER_REGISTER", PROVIDER_REGISTER, AI_VECTORS.PROVIDER_REGISTER],
  ["PROVIDER_UPDATE", PROVIDER_UPDATE, AI_VECTORS.PROVIDER_UPDATE],
  [
    "SERVING_GRANT, signed form",
    SERVING_GRANT_POST,
    AI_VECTORS.SERVING_GRANT_POST,
  ],
  ["SERVING_GRANT, own form", SERVING_GRANT_OWN, AI_VECTORS.SERVING_GRANT_OWN],
  ["CHANNEL_OPEN", CHANNEL_OPEN, AI_VECTORS.CHANNEL_OPEN],
  ["CHANNEL_CLAIM", CHANNEL_CLAIM, AI_VECTORS.CHANNEL_CLAIM],
  [
    "CHANNEL_CLOSE_COOP, sent by the provider",
    CHANNEL_CLOSE_COOP,
    AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PROVIDER,
  ],
  [
    "CHANNEL_CLOSE_COOP, sent by the payer",
    CHANNEL_CLOSE_COOP,
    AI_VECTORS.CHANNEL_CLOSE_COOP_BY_PAYER,
  ],
];

/** A struct's own fields as EIP-712 names them: "type name", in order. */
function fieldsOf(body: StructType): { name: string; type: string }[] {
  const own = encodeType(body);
  const inner = own.slice(body.name.length + 1, own.indexOf(")"));
  return inner.split(",").map((pair) => {
    const [type = "", name = ""] = pair.split(" ");
    return { name, type };
  });
}

describe("6529 AI's operations", () => {
  it("are on the vectors' network", () => {
    expect(txDomainSeparator(AI_NETWORK_ID)).toBe(AI_DOMAIN_SEPARATOR);
  });

  it.each(CASES)(
    "%s encodes to the validator's bytes, hashes and txId",
    (_name, op, vector) => {
      const header = txHeader(vector.header as Partial<TxHeader>);
      const primary = aiPrimaryStruct(op);
      expect(typeHash(primary)).toBe(vector.typeHash);
      expect(aiBodyCe(op, vector.body as never)).toBe(vector.ceBody);
      expect(hashStruct(TX_HEADER, header)).toBe(vector.headerHash);
      expect(hashStruct(op.body, vector.body)).toBe(vector.payloadHash);
      expect(
        typedDataDigest(
          AI_DOMAIN_SEPARATOR,
          hashStruct(primary, { header, body: vector.body })
        )
      ).toBe(vector.txId);
    }
  );

  it.each(AI_OPERATIONS.map((op) => [op.primaryType, op] as const))(
    "%s has GET /v1/ops's code, primary type and fields at rule version 16",
    (_primary, op) => {
      const row = CHAIN_OPS.find(
        (r) => r.name === op.name && r.opVersion === 1
      );
      expect(row?.opType).toBe(op.opType);
      if (op.variantCase === null) {
        expect(row?.primaryType).toBe(op.primaryType);
        expect(row?.variant).toBeNull();
        expect(fieldsOf(op.body)).toEqual(row?.body);
        return;
      }
      expect(row?.body).toBeNull();
      expect(row?.variant?.caseType).toBe("uint16");
      const found = row?.variant?.cases.find(
        (c) => "variantCase" in c && c.variantCase === op.variantCase
      );
      expect(found?.primaryType).toBe(op.primaryType);
      expect(fieldsOf(op.body)).toEqual(found?.body);
    }
  );

  it("covers every 6529 AI operation the chain runs at rule version 16", () => {
    const served = CHAIN_OPS.filter(
      (r) => r.opType >> 8 === 0x10 && r.listed
    ).map((r) => r.name);
    const here = [...new Set(AI_OPERATIONS.map((op) => op.name))];
    expect(here.sort()).toEqual([...served].sort());
  });

  it("names a model entry by its whole listing, as the chain does", () => {
    const listing = AI_VECTORS.MODEL_REGISTER.body as ModelRegisterBody;
    expect(modelIdOf(listing)).toBe(AI_VECTORS.MODEL_WITHDRAW.body.modelId);
    expect(
      modelIdOf({ ...listing, totalBytes: listing.totalBytes + 1n })
    ).not.toBe(AI_VECTORS.MODEL_WITHDRAW.body.modelId);
  });

  it("names a channel by the transaction that opened it", () => {
    expect(channelIdOf(AI_VECTORS.CHANNEL_OPEN.txId)).toBe(CHANNEL_1);
    expect(channelStateKey(CHANNEL_1)).toBe(`0x1204${CHANNEL_1.slice(2)}`);
  });

  it("refuses a body past the chain's maxima before any bytes are made", () => {
    const register = AI_VECTORS.PROVIDER_REGISTER.body;
    const fourContacts = {
      ...register,
      contact: Array(AI_LIST_MAX.CONTACTS + 1).fill(register.contact[0]),
    };
    expect(() => aiBodyCe(PROVIDER_REGISTER, fourContacts as never)).toThrow(
      ChainCodecError
    );
    const own = AI_VECTORS.SERVING_GRANT_OWN.body;
    const tooManyKeys = {
      ...own,
      keys: Array(AI_LIST_MAX.GRANT_KEYS + 1).fill(own.keys[0]),
    };
    expect(() => aiBodyCe(SERVING_GRANT_OWN, tooManyKeys as never)).toThrow(
      ChainCodecError
    );
    const claim = AI_VECTORS.CHANNEL_CLAIM.body;
    const longSignature = { ...claim, signature: `${claim.signature}0000` };
    expect(() => aiBodyCe(CHANNEL_CLAIM, longSignature as never)).toThrow(
      ChainCodecError
    );
  });
});
