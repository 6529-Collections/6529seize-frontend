import type { Hex } from "viem";

import { ASSET_VECTORS } from "@/__tests__/lib/chain/fixtures/assetVectors";

import type { FamilyFixtures } from "./types";

/**
 * Made-up asks, and the validator's lanes, vectors and examples, for the
 * operations of lib/chain/codec/families/assets.ts. The validator app
 * gives none of them a nonce place of its own (wallet-api.js), so none is
 * listed here. The type vectors are assetVectors.ts's, which names the
 * validator's files and their sha256: each body's type string and the
 * hash of its own type.
 */

const TOKEN: Hex = `0x${"a1".repeat(32)}`;
const WORK: Hex = `0x${"b2".repeat(32)}`;
const MANIFEST: Hex = `0x${"c3".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
/** A wallet's address as a 32-byte word: twelve zero bytes, then it. */
const WALLET_WORD: Hex = `0x${"00".repeat(12)}${"d4".repeat(20)}`;
/** A made-up CIDv1 (raw, sha2-256) as the chain carries it: 36 bytes. */
const DETAILS: Hex = `0x01551220${"e5".repeat(32)}`;

const typeOf = (name: keyof typeof ASSET_VECTORS) => ({
  bodyType: ASSET_VECTORS[name].bodyType,
  bodyTypeHash: ASSET_VECTORS[name].bodyTypeHash,
});

export const ASSETS_FIXTURES: FamilyFixtures = {
  asks: [
    {
      op: "ASSET_CREATE",
      body: {
        symbol: "MOSS",
        decimals: 2,
        cap: "100000000",
        supplyMode: 2,
        initialSupply: "250000",
        metadataCid: DETAILS,
      },
    },
    {
      op: "ASSET_MINT",
      body: {
        assetId: TOKEN,
        amount: "5000",
        recipientKind: 2,
        recipient: WALLET_WORD,
      },
    },
    {
      op: "ASSET_BURN",
      body: { assetId: TOKEN, amount: "1250" },
      over: { principal: null },
    },
    {
      op: "COLLECTION_CREATE",
      body: {
        conservationTier: 3,
        delayDays: 0,
        bans: [],
        metadataCid: DETAILS,
      },
    },
    {
      op: "CREATOR_ACCEPT",
      body: {
        workId: WORK,
        manifestHash: MANIFEST,
        classCount: 2,
        floor: 0,
        accept: 1,
      },
    },
    {
      op: "CLASS_ADD",
      body: {
        workId: WORK,
        role: 7,
        variation: 1,
        supplyRule: 1,
        cap: "50",
        startMs: "0",
        endMs: "0",
        decisionId: ZERO,
        unitsPerAward: "0",
        numbering: 2,
        binding: 1,
        saleHandler: 0,
        price: "0",
        giftRule: 1,
        giftFee: "0",
        saleFloor: "0",
        resale: {
          base: 1,
          rateBps: 500,
          priceRateBps: 0,
          minPerSale: "0",
          maxPerSale: "0",
          termEndMs: "0",
        },
        perMintMax: 0,
      },
    },
    {
      op: "NFT_BURN",
      body: { workId: WORK, classIndex: 2, serial: "0", quantity: "3" },
      over: { principal: null },
    },
  ],
  lanes: {},
  vectors: {
    ASSET_CREATE: typeOf("ASSET_CREATE"),
    ASSET_MINT: typeOf("ASSET_MINT"),
    ASSET_BURN: typeOf("ASSET_BURN"),
    COLLECTION_CREATE: typeOf("COLLECTION_CREATE"),
    CREATOR_ACCEPT: typeOf("CREATOR_ACCEPT"),
    CLASS_ADD: typeOf("CLASS_ADD"),
    NFT_BURN: typeOf("NFT_BURN"),
  },
  examples: {},
};
