/**
 * Tokens, 6529 NFTs and their market: the bodies of the fourteen
 * operations the chain added for them, at opVersion 1. Field order, CE
 * types and list maxima are copied from the validator's schema registry,
 * chain-tx `schema.rs` (rule version 12's created assets and NFT basics,
 * rule version 14's market), and its constants in `asset_ops.rs`,
 * `nft_ops.rs` and `market_ops.rs`.
 *
 * Each body's EIP-712 primary type is `<Name>(TxHeader header,<Name>Body
 * body)`, as for every other operation (envelope.ts `primaryStruct`).
 */
import type { OperationSchema } from "./ops";
import type { StructType, ValueOf } from "./schema";
import {
  bytes,
  bytes32,
  cidBytes,
  list,
  optional,
  set,
  string,
  struct,
  u128,
  u16,
  u32,
  u64,
  u8,
} from "./schema";

/**
 * Each operation's code, `(module << 8) | index` (chain-tx `ops.rs`).
 * Rule version 12 opens the tokens and the 6529 NFT; rule version 14 the
 * orders.
 */
export const AssetOpType = {
  ASSET_CREATE: 0x1401,
  ASSET_MINT: 0x1402,
  ASSET_BURN: 0x1403,
  COLLECTION_CREATE: 0x1405,
  WORK_CREATE: 0x1407,
  NFT_MINT: 0x1408,
  NFT_TRANSFER: 0x1409,
  NFT_BURN: 0x140a,
  ORDER_CREATE: 0x140c,
  ORDER_CANCEL: 0x140d,
  ORDER_FILL: 0x140e,
  CREATOR_ACCEPT: 0x1410,
  CLASS_ADD: 0x1411,
  RECEIPT_ACCEPT: 0x1413,
} as const;

export type AssetOpName = keyof typeof AssetOpType;

/** A token symbol's CE maximum, in bytes (`asset_ops::MAX_SYMBOL`). */
export const ASSET_SYMBOL_MAX = 11;

/** The CE maxima of the NFT bodies' lists (`nft_ops.rs`). */
export const NFT_LIST_MAX = {
  CREATORS: 64,
  POWERS: 32,
  SHARES: 32,
  BANS: 32,
  MINTS: 16,
} as const;

/**
 * The market bodies' CE maxima (`market_ops.rs`): the entries one cancel
 * takes, a fill's co-signatures and their size, and the most bytes of the
 * signed listing a fill carries.
 */
export const MARKET_MAX = {
  CANCEL_ENTRIES: 16,
  CO_SIGS: 15,
  SIG_BYTES: 65,
  SIGNED_BYTES: 317 + 4 + 65,
} as const;

// ------------------------------------------------------ the shared structs

/** A power a work lists: the power, who holds it and the rule among creators. */
export const POWER_TERM = struct("PowerTerm", [
  ["power", u8],
  ["holder", u8],
  ["rule", u8],
]);

/** One share of a split, in basis points. */
export const SHARE = struct("Share", [
  ["recipientKind", u8],
  ["recipient", bytes32],
  ["bps", u16],
]);

/** A work's rights statement. */
export const RIGHTS = struct("Rights", [
  ["basis", u8],
  ["licensor", bytes32],
  ["fromMs", u64],
  ["toMs", u64],
  ["instrument", bytes32],
  ["grants", u32],
  ["widenMask", u16],
]);

/** A class's resale terms. */
export const RESALE_TERMS = struct("ResaleTerms", [
  ["base", u8],
  ["rateBps", u16],
  ["priceRateBps", u16],
  ["minPerSale", u128],
  ["maxPerSale", u128],
  ["termEndMs", u64],
]);

/** One entry of NFT_MINT: who gets units, and how many. */
export const MINT_ENTRY = struct("MintEntry", [
  ["recipientKind", u8],
  ["recipient", bytes32],
  ["quantity", u64],
]);

/** A marketplace fee: who gets it, a rate and a flat part. */
export const FEE = struct("Fee", [
  ["recipient", bytes32],
  ["bps", u16],
  ["flat", u128],
]);

/** One order ORDER_CANCEL ends. */
export const ORDER_CANCEL_ENTRY = struct("OrderCancelEntry", [
  ["form", u8],
  ["ref", bytes32],
  ["startMs", u64],
  ["expiresMs", u64],
]);

// ------------------------------------------------------------ the bodies

/** 0x1401: a token, its decimal places, its cap and its supply. */
export const ASSET_CREATE_BODY = struct("AssetCreateBody", [
  ["symbol", string(ASSET_SYMBOL_MAX)],
  ["decimals", u8],
  ["cap", u128],
  ["supplyMode", u8],
  ["initialSupply", u128],
  ["metadataCid", cidBytes],
]);

/** 0x1402: more of a token, to a wallet's address word. */
export const ASSET_MINT_BODY = struct("AssetMintBody", [
  ["assetId", bytes32],
  ["amount", u128],
  ["recipientKind", u8],
  ["recipient", bytes32],
]);

/** 0x1403: some of a token the signing wallet holds, destroyed. */
export const ASSET_BURN_BODY = struct("AssetBurnBody", [
  ["assetId", bytes32],
  ["amount", u128],
]);

/** 0x1405: a collection. `bans` is a CE set: ascending, none repeated. */
export const COLLECTION_CREATE_BODY = struct("CollectionCreateBody", [
  ["conservationTier", u8],
  ["delayDays", u8],
  ["bans", set(u8, NFT_LIST_MAX.BANS)],
  ["metadataCid", cidBytes],
]);

/** 0x1407: a work, proposed as a draft its creators accept. */
export const WORK_CREATE_BODY = struct("WorkCreateBody", [
  ["collectionId", bytes32],
  ["hasController", u8],
  ["creators", list(bytes32, NFT_LIST_MAX.CREATORS)],
  ["contentRoot", bytes32],
  ["manifestHash", bytes32],
  ["contentCid", cidBytes],
  ["storageGrade", u8],
  ["mutability", u8],
  ["conservationTier", u8],
  ["floor", u16],
  ["rights", RIGHTS],
  ["powers", set(POWER_TERM, NFT_LIST_MAX.POWERS)],
  ["delayDays", u8],
  ["primarySplit", list(SHARE, NFT_LIST_MAX.SHARES)],
  ["resaleSplit", list(SHARE, NFT_LIST_MAX.SHARES)],
  ["noExport", u8],
  ["reEditionOf", bytes32],
]);

/** 0x1408: units of a class, minted to those the entries name. */
export const NFT_MINT_BODY = struct("NftMintBody", [
  ["workId", bytes32],
  ["classIndex", u8],
  ["mints", list(MINT_ENTRY, NFT_LIST_MAX.MINTS)],
  ["pay", u128],
  ["resultTime", u64],
  ["awardIndex", u32],
]);

/** 0x1409: units the signing wallet holds, sent to another. */
export const NFT_TRANSFER_BODY = struct("NftTransferBody", [
  ["workId", bytes32],
  ["classIndex", u8],
  ["serial", u64],
  ["quantity", u64],
  ["recipientKind", u8],
  ["recipient", bytes32],
  ["asReceipt", u8],
  ["fee", u128],
]);

/** 0x140A: units the signing wallet holds, destroyed. */
export const NFT_BURN_BODY = struct("NftBurnBody", [
  ["workId", bytes32],
  ["classIndex", u8],
  ["serial", u64],
  ["quantity", u64],
]);

/** 0x140C: a listing or a bid. */
export const ORDER_CREATE_BODY = struct("OrderCreateBody", [
  ["side", u8],
  ["workId", bytes32],
  ["classIndex", u8],
  ["serial", u64],
  ["quantity", u64],
  ["unitPrice", u128],
  ["endUnitPrice", u128],
  ["payAsset", bytes32],
  ["startMs", u64],
  ["expiresMs", u64],
  ["taker", bytes32],
  ["makerFee", FEE],
  ["bind", bytes32],
  ["minKeep", u128],
]);

/** 0x140D: orders ended. `orders` is a CE set: ascending, none repeated. */
export const ORDER_CANCEL_BODY = struct("OrderCancelBody", [
  ["orders", set(ORDER_CANCEL_ENTRY, MARKET_MAX.CANCEL_ENTRIES)],
]);

/** 0x140E: units bought from an order, at most `limit` each. */
export const ORDER_FILL_BODY = struct("OrderFillBody", [
  ["orderRef", bytes32],
  ["quantity", u64],
  ["serial", u64],
  ["limit", u128],
  ["takerFee", FEE],
  ["signed", optional(bytes(MARKET_MAX.SIGNED_BYTES))],
  ["coSigs", list(bytes(MARKET_MAX.SIG_BYTES), MARKET_MAX.CO_SIGS)],
]);

/** 0x1410: a creator's answer to a draft work, as it stands. */
export const CREATOR_ACCEPT_BODY = struct("CreatorAcceptBody", [
  ["workId", bytes32],
  ["manifestHash", bytes32],
  ["classCount", u8],
  ["floor", u16],
  ["accept", u8],
]);

/** 0x1411: one way of owning a work, fixed for good. */
export const CLASS_ADD_BODY = struct("ClassAddBody", [
  ["workId", bytes32],
  ["role", u8],
  ["variation", u8],
  ["supplyRule", u8],
  ["cap", u64],
  ["startMs", u64],
  ["endMs", u64],
  ["decisionId", bytes32],
  ["unitsPerAward", u64],
  ["numbering", u8],
  ["binding", u8],
  ["saleHandler", u8],
  ["price", u128],
  ["giftRule", u8],
  ["giftFee", u128],
  ["saleFloor", u128],
  ["resale", RESALE_TERMS],
  ["perMintMax", u32],
]);

/** 0x1413: the units a receipt holds, taken by the wallet it waits for. */
export const RECEIPT_ACCEPT_BODY = struct("ReceiptAcceptBody", [
  ["receiptId", bytes32],
  ["fee", u128],
]);

export type AssetCreateBody = ValueOf<typeof ASSET_CREATE_BODY>;
export type AssetMintBody = ValueOf<typeof ASSET_MINT_BODY>;
export type AssetBurnBody = ValueOf<typeof ASSET_BURN_BODY>;
export type CollectionCreateBody = ValueOf<typeof COLLECTION_CREATE_BODY>;
export type WorkCreateBody = ValueOf<typeof WORK_CREATE_BODY>;
export type NftMintBody = ValueOf<typeof NFT_MINT_BODY>;
export type NftTransferBody = ValueOf<typeof NFT_TRANSFER_BODY>;
export type NftBurnBody = ValueOf<typeof NFT_BURN_BODY>;
export type OrderCreateBody = ValueOf<typeof ORDER_CREATE_BODY>;
export type OrderCancelBody = ValueOf<typeof ORDER_CANCEL_BODY>;
export type OrderFillBody = ValueOf<typeof ORDER_FILL_BODY>;
export type CreatorAcceptBody = ValueOf<typeof CREATOR_ACCEPT_BODY>;
export type ClassAddBody = ValueOf<typeof CLASS_ADD_BODY>;
export type ReceiptAcceptBody = ValueOf<typeof RECEIPT_ACCEPT_BODY>;

/**
 * One of these operations at opVersion 1: an OperationSchema in all but
 * the type of its name, which ops.ts keeps to its own tables.
 */
export interface AssetOperation<B extends StructType = StructType> extends Omit<
  OperationSchema<B>,
  "name"
> {
  readonly name: AssetOpName;
}

function assetOperation<const B extends StructType>(
  name: AssetOpName,
  primaryType: string,
  body: B
): AssetOperation<B> {
  return {
    opType: AssetOpType[name],
    opVersion: 1,
    name,
    primaryType,
    body,
  };
}

export const ASSET_CREATE = assetOperation(
  "ASSET_CREATE",
  "AssetCreate",
  ASSET_CREATE_BODY
);
export const ASSET_MINT = assetOperation(
  "ASSET_MINT",
  "AssetMint",
  ASSET_MINT_BODY
);
export const ASSET_BURN = assetOperation(
  "ASSET_BURN",
  "AssetBurn",
  ASSET_BURN_BODY
);
export const COLLECTION_CREATE = assetOperation(
  "COLLECTION_CREATE",
  "CollectionCreate",
  COLLECTION_CREATE_BODY
);
export const WORK_CREATE = assetOperation(
  "WORK_CREATE",
  "WorkCreate",
  WORK_CREATE_BODY
);
export const NFT_MINT = assetOperation("NFT_MINT", "NftMint", NFT_MINT_BODY);
export const NFT_TRANSFER = assetOperation(
  "NFT_TRANSFER",
  "NftTransfer",
  NFT_TRANSFER_BODY
);
export const NFT_BURN = assetOperation("NFT_BURN", "NftBurn", NFT_BURN_BODY);
export const ORDER_CREATE = assetOperation(
  "ORDER_CREATE",
  "OrderCreate",
  ORDER_CREATE_BODY
);
export const ORDER_CANCEL = assetOperation(
  "ORDER_CANCEL",
  "OrderCancel",
  ORDER_CANCEL_BODY
);
export const ORDER_FILL = assetOperation(
  "ORDER_FILL",
  "OrderFill",
  ORDER_FILL_BODY
);
export const CREATOR_ACCEPT = assetOperation(
  "CREATOR_ACCEPT",
  "CreatorAccept",
  CREATOR_ACCEPT_BODY
);
export const CLASS_ADD = assetOperation(
  "CLASS_ADD",
  "ClassAdd",
  CLASS_ADD_BODY
);
export const RECEIPT_ACCEPT = assetOperation(
  "RECEIPT_ACCEPT",
  "ReceiptAccept",
  RECEIPT_ACCEPT_BODY
);

/** The fourteen, in code order. */
export const ASSET_OPERATIONS = [
  ASSET_CREATE,
  ASSET_MINT,
  ASSET_BURN,
  COLLECTION_CREATE,
  WORK_CREATE,
  NFT_MINT,
  NFT_TRANSFER,
  NFT_BURN,
  ORDER_CREATE,
  ORDER_CANCEL,
  ORDER_FILL,
  CREATOR_ACCEPT,
  CLASS_ADD,
  RECEIPT_ACCEPT,
] as const;
