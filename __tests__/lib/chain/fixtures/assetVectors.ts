import type { Hex } from "viem";

/**
 * Type and body vectors of the token, 6529 NFT and market operations,
 * copied from the 6529 validator's reference vectors
 * (`crates/chain-tx/vectors/spec`) at commit 0d5bd14f:
 *
 * - `vectors-assets.json` (sha256
 *   ae8c906635b91c7d0237552a8849d210dd2ae3eff868ebbc7f7ce22734d693a1):
 *   `assetsTypes.bodies`, each body's primary type, bodyType and the hash
 *   of the body's own type, and `assetsTypes.bodyBytes`, each body and its
 *   CE bytes;
 * - `vectors-nft.json` (sha256
 *   8ea69927deee8c494e922f6744fc83f67d9f17991229b5780764fe36e26f49fa) and
 *   `vectors-market.json` (sha256
 *   7c2e6c9a3594f1010e194dc6c6b94dd61d3d20c828e60b79d9773ab227f8cb96):
 *   `nftTypes.bodies` and `marketTypes.bodies`, the same and each body's
 *   CE bytes. Those files give the bytes alone; each `body` here is those
 *   bytes read field by field in the schema's order, which the tests hold
 *   to the bytes both ways.
 */

export interface AssetVector {
  readonly opType: number;
  readonly primaryType: string;
  readonly bodyType: string;
  readonly bodyTypeHash: Hex;
  readonly body: Readonly<Record<string, unknown>>;
  readonly bytes: Hex;
}

const word = (byte: string): Hex => `0x${byte.repeat(32)}`;
const addressWord = (byte: string): Hex =>
  `0x${"00".repeat(12)}${byte.repeat(20)}`;
const ZERO = word("00");
/** A CIDv1 of 32 bytes of 0x07, as the NFT vectors give one. */
const NFT_CID: Hex = `0x01551220${"07".repeat(32)}`;

export const ASSET_VECTORS = {
  ASSET_CREATE: {
    opType: 0x1401,
    primaryType: "AssetCreate",
    bodyType:
      "AssetCreateBody(string symbol,uint8 decimals,uint128 cap,uint8 supplyMode,uint128 initialSupply,bytes metadataCid)",
    bodyTypeHash:
      "0x6df398dc248f2ac19c3220f4f97248808f3fa6943e84317ac8e126c890078d6e",
    body: {
      symbol: "MEME",
      decimals: 18,
      cap: 1_000_000_000_000_000_000_000n,
      supplyMode: 2,
      initialSupply: 100_000_000_000_000_000_000n,
      metadataCid: `0x0181011220${"07".repeat(32)}`,
    },
    bytes:
      "0x000000044d454d4512000000000000003635c9adc5dea000000200000000000000056bc75e2d631000000000002501810112200707070707070707070707070707070707070707070707070707070707070707",
  },
  ASSET_MINT: {
    opType: 0x1402,
    primaryType: "AssetMint",
    bodyType:
      "AssetMintBody(bytes32 assetId,uint128 amount,uint8 recipientKind,bytes32 recipient)",
    bodyTypeHash:
      "0x229b2225122f1d18d74f67dabcd67ab33a67570ca57d44d425343639df6e09d7",
    body: {
      assetId: word("09"),
      amount: 1_000_000_000_000_000_000n,
      recipientKind: 2,
      recipient: addressWord("a2"),
    },
    bytes:
      "0x090909090909090909090909090909090909090909090909090909090909090900000000000000000de0b6b3a764000002000000000000000000000000a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2",
  },
  ASSET_BURN: {
    opType: 0x1403,
    primaryType: "AssetBurn",
    bodyType: "AssetBurnBody(bytes32 assetId,uint128 amount)",
    bodyTypeHash:
      "0x8fc69945c31419b238d11fdbc6cf7ec474b32b5a3ee42ad45fe1920f9635ea06",
    body: { assetId: word("09"), amount: 1_000_000_000_000_000_000n },
    bytes:
      "0x090909090909090909090909090909090909090909090909090909090909090900000000000000000de0b6b3a7640000",
  },
  COLLECTION_CREATE: {
    opType: 0x1405,
    primaryType: "CollectionCreate",
    bodyType:
      "CollectionCreateBody(uint8 conservationTier,uint8 delayDays,uint8[] bans,bytes metadataCid)",
    bodyTypeHash:
      "0x3911151b2c936b435d4a6439b47a0f0bd02767c777dcd69523f94aac45233a58",
    body: {
      conservationTier: 3,
      delayDays: 7,
      bans: [2, 9],
      metadataCid: NFT_CID,
    },
    bytes:
      "0x030700000002020900000024015512200707070707070707070707070707070707070707070707070707070707070707",
  },
  WORK_CREATE: {
    opType: 0x1407,
    primaryType: "WorkCreate",
    bodyType:
      "WorkCreateBody(bytes32 collectionId,uint8 hasController,bytes32[] creators,bytes32 contentRoot,bytes32 manifestHash,bytes contentCid,uint8 storageGrade,uint8 mutability,uint8 conservationTier,uint16 floor,Rights rights,PowerTerm[] powers,uint8 delayDays,Share[] primarySplit,Share[] resaleSplit,uint8 noExport,bytes32 reEditionOf)PowerTerm(uint8 power,uint8 holder,uint8 rule)Rights(uint8 basis,bytes32 licensor,uint64 fromMs,uint64 toMs,bytes32 instrument,uint32 grants,uint16 widenMask)Share(uint8 recipientKind,bytes32 recipient,uint16 bps)",
    bodyTypeHash:
      "0x994e09478a297ef8dbf04eeb2c06c5125964e3c7a1d8481b4f9d547332ab47b9",
    body: {
      collectionId: ZERO,
      hasController: 0,
      creators: [word("51")],
      contentRoot: word("6c"),
      manifestHash: word("6d"),
      contentCid: NFT_CID,
      storageGrade: 1,
      mutability: 1,
      conservationTier: 3,
      floor: 0,
      rights: {
        basis: 1,
        licensor: ZERO,
        fromMs: 0n,
        toMs: 0n,
        instrument: ZERO,
        grants: 0,
        widenMask: 0,
      },
      powers: [
        { power: 1, holder: 1, rule: 1 },
        { power: 2, holder: 1, rule: 1 },
      ],
      delayDays: 7,
      primarySplit: [
        { recipientKind: 2, recipient: addressWord("a1"), bps: 10_000 },
      ],
      resaleSplit: [
        { recipientKind: 2, recipient: addressWord("a1"), bps: 10_000 },
      ],
      noExport: 0,
      reEditionOf: ZERO,
    },
    bytes:
      "0x0000000000000000000000000000000000000000000000000000000000000000000000000151515151515151515151515151515151515151515151515151515151515151516c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d00000024015512200707070707070707070707070707070707070707070707070707070707070707010103000001000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000002010101020101070000000102000000000000000000000000a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a127100000000102000000000000000000000000a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a12710000000000000000000000000000000000000000000000000000000000000000000",
  },
  NFT_MINT: {
    opType: 0x1408,
    primaryType: "NftMint",
    bodyType:
      "NftMintBody(bytes32 workId,uint8 classIndex,MintEntry[] mints,uint128 pay,uint64 resultTime,uint32 awardIndex)MintEntry(uint8 recipientKind,bytes32 recipient,uint64 quantity)",
    bodyTypeHash:
      "0xde6738452e43cca83798f1dd784794ec2777b137514160a30bfc376a6452f144",
    body: {
      workId: word("09"),
      classIndex: 1,
      mints: [
        { recipientKind: 2, recipient: addressWord("a4"), quantity: 5n },
        { recipientKind: 2, recipient: addressWord("a5"), quantity: 1n },
      ],
      pay: 0n,
      resultTime: 0n,
      awardIndex: 0,
    },
    bytes:
      "0x0909090909090909090909090909090909090909090909090909090909090909010000000202000000000000000000000000a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4000000000000000502000000000000000000000000a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5a5000000000000000100000000000000000000000000000000000000000000000000000000",
  },
  NFT_TRANSFER: {
    opType: 0x1409,
    primaryType: "NftTransfer",
    bodyType:
      "NftTransferBody(bytes32 workId,uint8 classIndex,uint64 serial,uint64 quantity,uint8 recipientKind,bytes32 recipient,uint8 asReceipt,uint128 fee)",
    bodyTypeHash:
      "0xbd09ff684c8a5c7b5f0f7142996acd529a6c8ccb54ea5950d3c1b5edb577630d",
    body: {
      workId: word("09"),
      classIndex: 2,
      serial: 3n,
      quantity: 1n,
      recipientKind: 2,
      recipient: addressWord("a4"),
      asReceipt: 0,
      fee: 0n,
    },
    bytes:
      "0x0909090909090909090909090909090909090909090909090909090909090909020000000000000003000000000000000102000000000000000000000000a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a4a40000000000000000000000000000000000",
  },
  NFT_BURN: {
    opType: 0x140a,
    primaryType: "NftBurn",
    bodyType:
      "NftBurnBody(bytes32 workId,uint8 classIndex,uint64 serial,uint64 quantity)",
    bodyTypeHash:
      "0xbda1cbe2b6f722aaed71723c6d7916f1d97ea95d8c05331b7b448add38c7f1fa",
    body: { workId: word("09"), classIndex: 1, serial: 0n, quantity: 4n },
    bytes:
      "0x09090909090909090909090909090909090909090909090909090909090909090100000000000000000000000000000004",
  },
  ORDER_CREATE: {
    opType: 0x140c,
    primaryType: "OrderCreate",
    bodyType:
      "OrderCreateBody(uint8 side,bytes32 workId,uint8 classIndex,uint64 serial,uint64 quantity,uint128 unitPrice,uint128 endUnitPrice,bytes32 payAsset,uint64 startMs,uint64 expiresMs,bytes32 taker,Fee makerFee,bytes32 bind,uint128 minKeep)Fee(bytes32 recipient,uint16 bps,uint128 flat)",
    bodyTypeHash:
      "0xd6c739a90823fc2885eeadd72beb2051d69a2d2f83098b2edac4b24826c1efd8",
    body: {
      side: 1,
      workId: word("09"),
      classIndex: 1,
      serial: 0n,
      quantity: 5n,
      unitPrice: 100_000_000_000_000_000_000n,
      endUnitPrice: 100_000_000_000_000_000_000n,
      payAsset:
        "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e",
      startMs: 0n,
      expiresMs: 1_802_592_000_000n,
      taker: ZERO,
      makerFee: { recipient: ZERO, bps: 0, flat: 0n },
      bind: word("01"),
      minKeep: 0n,
    },
    bytes:
      "0x010909090909090909090909090909090909090909090909090909090909090909010000000000000000000000000000000500000000000000056bc75e2d6310000000000000000000056bc75e2d63100000805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e0000000000000000000001a3b2db180000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000010101010101010101010101010101010101010101010101010101010101010100000000000000000000000000000000",
  },
  ORDER_CANCEL: {
    opType: 0x140d,
    primaryType: "OrderCancel",
    bodyType:
      "OrderCancelBody(OrderCancelEntry[] orders)OrderCancelEntry(uint8 form,bytes32 ref,uint64 startMs,uint64 expiresMs)",
    bodyTypeHash:
      "0xba297ceca71d640cd2f945a1306a6e4f592bda5adc660657dc7965688d946237",
    body: {
      orders: [
        { form: 1, ref: word("01"), startMs: 0n, expiresMs: 0n },
        { form: 1, ref: word("02"), startMs: 0n, expiresMs: 0n },
      ],
    },
    bytes:
      "0x000000020101010101010101010101010101010101010101010101010101010101010101010000000000000000000000000000000001020202020202020202020202020202020202020202020202020202020202020200000000000000000000000000000000",
  },
  ORDER_FILL: {
    opType: 0x140e,
    primaryType: "OrderFill",
    bodyType:
      "OrderFillBody(bytes32 orderRef,uint64 quantity,uint64 serial,uint128 limit,Fee takerFee,bytes signed,bytes[] coSigs)Fee(bytes32 recipient,uint16 bps,uint128 flat)",
    bodyTypeHash:
      "0x50eea36d2e6b2120882a05d497a26b9adbe089fd954d292d30457ed97b1f69b4",
    body: {
      orderRef: word("03"),
      quantity: 2n,
      serial: 0n,
      limit: 250_000_000_000_000_000_000n,
      takerFee: { recipient: ZERO, bps: 0, flat: 0n },
      // An optional's zero value is "absent" (P28 2.6).
      signed: "0x",
      coSigs: [],
    },
    bytes:
      "0x030303030303030303030303030303030303030303030303030303030303030300000000000000020000000000000000000000000000000d8d726b7177a8000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
  },
  CREATOR_ACCEPT: {
    opType: 0x1410,
    primaryType: "CreatorAccept",
    bodyType:
      "CreatorAcceptBody(bytes32 workId,bytes32 manifestHash,uint8 classCount,uint16 floor,uint8 accept)",
    bodyTypeHash:
      "0x390da4135661c129ecc136a6c7105419674da4e50778f8a20fed78a16feb1dc3",
    body: {
      workId: word("09"),
      manifestHash: word("6d"),
      classCount: 2,
      floor: 0x0110,
      accept: 1,
    },
    bytes:
      "0x09090909090909090909090909090909090909090909090909090909090909096d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d6d02011001",
  },
  CLASS_ADD: {
    opType: 0x1411,
    primaryType: "ClassAdd",
    bodyType:
      "ClassAddBody(bytes32 workId,uint8 role,uint8 variation,uint8 supplyRule,uint64 cap,uint64 startMs,uint64 endMs,bytes32 decisionId,uint64 unitsPerAward,uint8 numbering,uint8 binding,uint8 saleHandler,uint128 price,uint8 giftRule,uint128 giftFee,uint128 saleFloor,ResaleTerms resale,uint32 perMintMax)ResaleTerms(uint8 base,uint16 rateBps,uint16 priceRateBps,uint128 minPerSale,uint128 maxPerSale,uint64 termEndMs)",
    bodyTypeHash:
      "0x9a10980e3d556c92588a9d8b45299cb72c60c9325b982ade32af20e448569ce8",
    body: {
      workId: word("09"),
      role: 7,
      variation: 1,
      supplyRule: 1,
      cap: 100n,
      startMs: 0n,
      endMs: 0n,
      decisionId: ZERO,
      unitsPerAward: 0n,
      numbering: 1,
      binding: 1,
      saleHandler: 0,
      price: 0n,
      giftRule: 1,
      giftFee: 0n,
      saleFloor: 0n,
      resale: {
        base: 2,
        rateBps: 500,
        priceRateBps: 0,
        minPerSale: 0n,
        maxPerSale: 0n,
        termEndMs: 0n,
      },
      perMintMax: 0,
    },
    bytes:
      "0x090909090909090909090909090909090909090909090909090909090909090907010100000000000000640000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000010100000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000000201f400000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000",
  },
  RECEIPT_ACCEPT: {
    opType: 0x1413,
    primaryType: "ReceiptAccept",
    bodyType: "ReceiptAcceptBody(bytes32 receiptId,uint128 fee)",
    bodyTypeHash:
      "0xb29348c2fc5b2543d8ab14e7bd5ee61b89613538e155228870bcb9efd9a3b395",
    body: { receiptId: word("0a"), fee: 0n },
    bytes:
      "0x0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a00000000000000000000000000000000",
  },
} as const satisfies Readonly<Record<string, AssetVector>>;
