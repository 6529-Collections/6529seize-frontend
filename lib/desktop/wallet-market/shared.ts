/**
 * Trades for 6529 Desktop: what the market checks share (refusals, item
 * and amount rules, the table's bounds). See `check.ts` for the rules in
 * words; 6529 Desktop mirrors them in `wallet/market.rs`.
 */

import type { Hex } from "viem";
import {
  MARKET_CONDUIT,
  MARKET_SEAPORT,
  MARKET_WETH,
  MARKET_ZERO,
  MARKET_ZONE,
} from "@/components/collect/market-validation";
import {
  MARKET_COLLECTIONS,
  MARKET_LIMITS,
  type MarketCollection,
} from "./table";

export interface MarketFee {
  readonly recipient: string;
  /** What this fill pays the recipient, in wei. */
  readonly amountWei: bigint;
}

const BURN = MARKET_LIMITS.burnAddress;
export const MAX_SPEND = BigInt(MARKET_LIMITS.maxSpendWei);
export const MAX_COPIES = BigInt(MARKET_LIMITS.maxCopies);

export class Refusal extends Error {}

export const MARKET_RULE = "market-rule";

export function rule(condition: unknown): asserts condition {
  if (!Boolean(condition)) throw new Refusal(MARKET_RULE);
}

export const lower = (value: string): string => value.toLowerCase();

/** Addresses a buyer never sends an NFT to. */
export function isForbiddenRecipient(address: string): boolean {
  const value = lower(address);
  return (
    value === MARKET_ZERO ||
    value === BURN ||
    value === MARKET_SEAPORT ||
    value === MARKET_CONDUIT ||
    value === MARKET_ZONE ||
    value === MARKET_WETH ||
    MARKET_COLLECTIONS.some((collection) => collection.address === value)
  );
}

/** Seaport's signature sizes: 64/65 bytes, or a bulk listing's 64/65 + 3 + 32 * depth. */
export function isSignatureLength(bytes: number): boolean {
  if (bytes === 64 || bytes === 65) return true;
  for (const base of [67, 68]) {
    const proof = bytes - base;
    if (
      proof > 0 &&
      proof % 32 === 0 &&
      proof / 32 <= MARKET_LIMITS.maxBulkProofDepth
    ) {
      return true;
    }
  }
  return false;
}

export const hexBytes = (value: Hex): number => (value.length - 2) / 2;

/** `amount * numerator / denominator`, which must be exact. */
export function scale(
  amount: bigint,
  numerator: bigint,
  denominator: bigint
): bigint {
  const product = amount * numerator;
  rule(product % denominator === 0n);
  return product / denominator;
}

export interface OrderItem {
  readonly itemType: number;
  readonly token: string;
  readonly identifierOrCriteria: bigint;
  readonly startAmount: bigint;
  readonly endAmount: bigint;
}

/** The most copies an order may carry of a collection's token. */
export const copyLimit = (collection: MarketCollection): bigint =>
  collection.standard === "erc721" ? 1n : MAX_COPIES;

/** A table NFT item: its collection, with a fixed amount. */
export function nftOf(
  item: OrderItem | undefined
): MarketCollection | undefined {
  const collection = MARKET_COLLECTIONS.find(
    (entry) => entry.address === lower(item?.token ?? "")
  );
  return item &&
    collection?.itemType === item.itemType &&
    item.startAmount === item.endAmount &&
    item.startAmount > 0n &&
    item.startAmount <= copyLimit(collection)
    ? collection
    : undefined;
}

/** Payment amounts in an order stay below 2^100 (so scaled fills and 16 of them add up exactly on both sides). */
export const MAX_ORDER_AMOUNT = BigInt(MARKET_LIMITS.maxOrderAmount);

/** The conduit keys another wallet's filled order may name. */
export const isFillConduitKey = (key: string): boolean =>
  (MARKET_LIMITS.fillConduitKeys as readonly string[]).includes(
    key.toLowerCase()
  );

export const MAX_FEE_BPS = BigInt(MARKET_LIMITS.maxFeeBps);
