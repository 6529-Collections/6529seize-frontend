/**
 * Trades for 6529 Desktop: the Seaport orders and calls a browser wallet
 * may sign or send through forwarding, and the canonical form of that
 * table.
 *
 * The pins are the Collect market's own (`market-validation.ts`): Seaport
 * 1.6 on Ethereum, the OpenSea conduit and signed zone, the four 6529
 * collections, ETH and WETH. Everything a trade costs or pays is in the
 * order or the call itself, so the check needs nothing but the request and
 * this table. 6529 Desktop keeps the same table and reports the SHA-256 of
 * its canonical JSON as `marketOrders` in its capabilities; the website
 * forwards a trade only when the two are equal.
 */

import { sha256 } from "viem";
import {
  MARKET_CONDUIT,
  MARKET_CONDUIT_KEY,
  MARKET_ORDER_TYPES,
  MARKET_SEAPORT,
  MARKET_WETH,
  MARKET_ZERO,
  MARKET_ZERO_HASH,
  MARKET_ZONE,
  NFT_TYPES,
} from "@/components/collect/market-validation";
import { canonicalJson } from "@/lib/desktop/wallet-transactions/hash";

/** Format version of the canonical table. */
const MARKET_TABLE_VERSION = 1;

export const MARKET_CHAIN_ID = 1;

/** Seaport's EIP-712 domain name and version (the chain and contract are pinned above). */
const MARKET_DOMAIN_NAME = "Seaport";
const MARKET_DOMAIN_VERSION = "1.6";

/** Seaport's EIP-712 domain exactly as the market signs it (`marketTypedData`). */
export const MARKET_ORDER_DOMAIN = {
  name: MARKET_DOMAIN_NAME,
  version: MARKET_DOMAIN_VERSION,
  chainId: MARKET_CHAIN_ID,
  verifyingContract: MARKET_SEAPORT,
} as const;

/** The trades 6529 Desktop forwards (each later item adds its action). */
export const MARKET_ACTIONS = [
  "buy",
  "cancel",
  "list",
  "offer",
  "approve",
  "accept",
] as const;

export type MarketAction = (typeof MARKET_ACTIONS)[number];

/**
 * Bounds the host can check from the request alone.
 * - `maxSpendWei`: the most one buy may spend (ETH sent or WETH paid).
 * - `maxCopies`: the most copies one order may carry (ERC-1155).
 * - `maxFeeItems`: consideration items after the seller's.
 * - `maxExtraDataBytes`: the signed zone's data on a restricted order.
 * - `maxBulkProofDepth`: a bulk listing's signature proof (Seaport allows 24).
 * - `maxFeeBps`: fees as a share of an order's price, in basis points.
 * - `maxOrderSeconds`: the longest a listing or offer may run (the trade
 *   sheet's own limit is 30 days).
 * - `orderClockSkewSeconds`: how far a listing or offer may start after the
 *   checker's clock (and end after it plus `maxOrderSeconds`).
 * - `maxOrderAmount`: every payment amount in an order stays below it
 *   (2^100), so scaled fills and sums are exact on both sides.
 * - `maxCriteriaProof`: the longest collection-offer proof a sale carries.
 * - `burnAddress`: never a buy's delivery address.
 * - `fillConduitKeys`: the conduit keys another wallet's filled order may
 *   name (the buyer's or seller's own conduit is always the OpenSea one).
 */
export const MARKET_LIMITS = {
  maxSpendWei: "10000000000000000000",
  maxCopies: "100000",
  maxFeeItems: 15,
  maxExtraDataBytes: 512,
  maxBulkProofDepth: 24,
  maxFeeBps: 1500,
  maxOrderSeconds: 2_592_000,
  orderClockSkewSeconds: 600,
  maxOrderAmount: "1267650600228229401496703205376",
  maxCriteriaProof: 32,
  burnAddress: "0x000000000000000000000000000000000000dead",
  fillConduitKeys: [MARKET_ZERO_HASH, MARKET_CONDUIT_KEY],
} as const;

export interface MarketCollection {
  readonly address: string;
  readonly standard: "erc721" | "erc1155";
  /** Seaport item type: 2 (ERC-721) or 3 (ERC-1155). */
  readonly itemType: 2 | 3;
}

/** The 6529 collections the market trades (the market's own list). */
export const MARKET_COLLECTIONS: readonly MarketCollection[] = Object.entries(
  NFT_TYPES
).map(([address, itemType]) => {
  if (itemType !== 2 && itemType !== 3) throw new Error("market table");
  return {
    address,
    standard: itemType === 2 ? "erc721" : "erc1155",
    itemType,
  };
});

export interface MarketCurrency {
  readonly symbol: "ETH" | "WETH";
  readonly token: string;
  /** Seaport item type: 0 (native) or 1 (ERC-20). */
  readonly itemType: 0 | 1;
}

export const MARKET_CURRENCIES: readonly MarketCurrency[] = [
  { symbol: "ETH", token: MARKET_ZERO, itemType: 0 },
  { symbol: "WETH", token: MARKET_WETH, itemType: 1 },
];

/** The canonical Solidity signatures of the Seaport calls (listings and offers are signatures). */
const ORDER_PARAMETERS =
  "(address,address,(uint8,address,uint256,uint256,uint256)[],(uint8,address,uint256,uint256,uint256,address)[],uint8,uint256,uint256,bytes32,uint256,bytes32,uint256)";
export const MARKET_FUNCTIONS: Readonly<
  Record<"buy" | "cancel" | "approve" | "approveAll", string>
> = {
  buy: `fulfillAdvancedOrder((${ORDER_PARAMETERS},uint120,uint120,bytes,bytes),(uint256,uint8,uint256,uint256,bytes32[])[],bytes32,address)`,
  // `OrderComponents[]`: the same tuple, with `counter` last.
  cancel: `cancel(${ORDER_PARAMETERS}[])`,
  // Approvals for the conduit only: a WETH amount, one ERC-721 token, or
  // all of an ERC-1155 collection.
  approve: "approve(address,uint256)",
  approveAll: "setApprovalForAll(address,bool)",
};

/** The table as plain data, before canonical ordering. */
function marketTable() {
  return {
    v: MARKET_TABLE_VERSION,
    chainId: MARKET_CHAIN_ID,
    seaport: MARKET_SEAPORT,
    domain: { name: MARKET_DOMAIN_NAME, version: MARKET_DOMAIN_VERSION },
    orderTypes: MARKET_ORDER_TYPES,
    conduitKey: MARKET_CONDUIT_KEY,
    conduit: MARKET_CONDUIT,
    zone: MARKET_ZONE,
    collections: MARKET_COLLECTIONS,
    currencies: MARKET_CURRENCIES,
    actions: MARKET_ACTIONS,
    functions: MARKET_FUNCTIONS,
    limits: MARKET_LIMITS,
  };
}

/** Canonical JSON: keys sorted at every level, arrays in order. */
export const canonicalMarketJson = (): string => canonicalJson(marketTable());

let ownHash: string | null = null;

/** SHA-256 of the canonical JSON (64 lower-case hex), computed once. */
export function walletMarketHash(): string {
  ownHash ??= sha256(new TextEncoder().encode(canonicalMarketJson())).slice(2);
  return ownHash;
}
