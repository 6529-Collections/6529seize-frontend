/**
 * Trades for 6529 Desktop: the checks a Seaport listing or offer signature
 * must pass (the caller has matched the exact domain and types). 6529
 * Desktop applies the same checks (`wallet/market.rs`); the shared vectors
 * prove the two agree. See `check.ts` for the rules in words.
 */

import {
  MARKET_CONDUIT_KEY,
  MARKET_ZERO,
  MARKET_ZERO_HASH,
  MARKET_ZONE,
} from "@/components/collect/market-validation";
import {
  lower,
  MARKET_RULE,
  type MarketFee,
  MAX_FEE_BPS,
  MAX_ORDER_AMOUNT,
  MAX_SPEND,
  nftOf,
  type OrderItem,
  Refusal,
  rule,
} from "./shared";
import {
  MARKET_CURRENCIES,
  MARKET_LIMITS,
  type MarketCollection,
  type MarketCurrency,
} from "./table";

/** A checked listing or offer signature: every value comes from the order. */
export interface MarketOrder {
  readonly action: "list" | "offer";
  readonly collection: MarketCollection;
  readonly tokenId: bigint;
  /** Copies the order covers. */
  readonly quantity: bigint;
  readonly currency: MarketCurrency;
  /** The price: what a buyer pays for a listing, what the signer gives for an offer. */
  readonly totalWei: bigint;
  /** What the seller receives after fees (the signer, for a listing). */
  readonly sellerWei: bigint;
  readonly fees: readonly MarketFee[];
  readonly orderType: number;
  readonly startTime: bigint;
  readonly endTime: bigint;
}

const MAX_ORDER_SECONDS = BigInt(MARKET_LIMITS.maxOrderSeconds);
const CLOCK_SKEW = BigInt(MARKET_LIMITS.orderClockSkewSeconds);
const UINT = /^(0|[1-9]\d{0,77})$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const BYTES32 = /^0x[0-9a-fA-F]{64}$/;

type Json = Readonly<Record<string, unknown>>;

const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A uint as the wallet's JSON carries it: a safe integer or a decimal string. */
function uintField(value: unknown): bigint {
  if (typeof value === "number") {
    rule(Number.isSafeInteger(value) && value >= 0);
    return BigInt(value);
  }
  rule(typeof value === "string" && UINT.test(value));
  const parsed = BigInt(value);
  rule(parsed < 2n ** 256n);
  return parsed;
}

function addressField(value: unknown): string {
  rule(typeof value === "string" && ADDRESS.test(value));
  return lower(value);
}

function bytes32Field(value: unknown): string {
  rule(typeof value === "string" && BYTES32.test(value));
  return lower(value);
}

interface SignedItem extends OrderItem {
  readonly recipient: string | null;
}

function signedItem(value: unknown, withRecipient: boolean): SignedItem {
  rule(isJson(value));
  return {
    itemType: Number(uintField(value["itemType"])),
    token: addressField(value["token"]),
    identifierOrCriteria: uintField(value["identifierOrCriteria"]),
    startAmount: uintField(value["startAmount"]),
    endAmount: uintField(value["endAmount"]),
    recipient: withRecipient ? addressField(value["recipient"]) : null,
  };
}

/** A payment item in `currency`: identifier 0, fixed amount above 0, a recipient. */
function isPayment(item: SignedItem, currency: MarketCurrency): boolean {
  return (
    item.itemType === currency.itemType &&
    item.token === currency.token &&
    item.identifierOrCriteria === 0n &&
    item.startAmount === item.endAmount &&
    item.startAmount > 0n &&
    item.startAmount < MAX_ORDER_AMOUNT &&
    item.recipient !== null &&
    item.recipient !== MARKET_ZERO
  );
}

/** The listing's terms: the NFT, for payments in one currency, the signer first. */
function listingTerms(
  offerer: string,
  offered: SignedItem,
  collection: MarketCollection,
  items: readonly SignedItem[]
) {
  const first = items[0]!;
  const currency = MARKET_CURRENCIES.find(
    (item) => item.itemType === first.itemType
  );
  rule(currency && first.recipient === offerer);
  rule(items.every((item) => isPayment(item, currency)));
  return {
    action: "list" as const,
    collection,
    nft: offered,
    currency,
    totalWei: items.reduce((sum, item) => sum + item.startAmount, 0n),
    fees: items.slice(1),
  };
}

/** The offer's terms: WETH for one exact table NFT delivered to the signer. */
function offerTerms(
  offerer: string,
  offered: SignedItem,
  items: readonly SignedItem[]
) {
  const first = items[0]!;
  const weth = MARKET_CURRENCIES.find((item) => item.symbol === "WETH")!;
  const wanted = nftOf(first);
  rule(
    wanted &&
      first.recipient === offerer &&
      offered.itemType === weth.itemType &&
      offered.token === weth.token &&
      offered.identifierOrCriteria === 0n &&
      offered.startAmount === offered.endAmount &&
      offered.startAmount > 0n &&
      offered.startAmount <= MAX_SPEND
  );
  const fees = items.slice(1);
  rule(fees.every((item) => isPayment(item, weth)));
  return {
    action: "offer" as const,
    collection: wanted,
    nft: first,
    currency: weth,
    totalWei: offered.startAmount,
    fees,
  };
}

/**
 * Checks a Seaport `OrderComponents` message (domain and types already
 * matched) for the signing wallet. Throws `Refusal` ("wrong-wallet" when the
 * order is another wallet's, else "market-rule").
 */
function checkOrder(
  message: Json,
  signer: string,
  nowSeconds: bigint
): MarketOrder {
  const offerer = addressField(message["offerer"]);
  if (offerer !== lower(signer)) throw new Refusal("wrong-wallet");
  const orderType = Number(uintField(message["orderType"]));
  rule(orderType >= 0 && orderType <= 3);
  rule(
    addressField(message["zone"]) ===
      (orderType >= 2 ? MARKET_ZONE : MARKET_ZERO)
  );
  rule(bytes32Field(message["zoneHash"]) === MARKET_ZERO_HASH);
  rule(bytes32Field(message["conduitKey"]) === MARKET_CONDUIT_KEY);
  uintField(message["salt"]);
  uintField(message["counter"]);
  const startTime = uintField(message["startTime"]);
  const endTime = uintField(message["endTime"]);
  rule(
    startTime < endTime &&
      endTime < 2n ** 64n &&
      endTime - startTime <= MAX_ORDER_SECONDS
  );
  // Live now, not later: an order starts by the clock (with skew) and ends
  // within the longest run from it.
  rule(
    startTime <= nowSeconds + CLOCK_SKEW &&
      endTime <= nowSeconds + MAX_ORDER_SECONDS + CLOCK_SKEW
  );
  const offerList = message["offer"];
  const considerationList = message["consideration"];
  rule(Array.isArray(offerList) && Array.isArray(considerationList));
  rule(offerList.length === 1);
  rule(
    considerationList.length >= 1 &&
      considerationList.length <= MARKET_LIMITS.maxFeeItems + 1
  );
  const offered = signedItem(offerList[0], false);
  const items = considerationList.map((item: unknown) =>
    signedItem(item, true)
  );
  const listed = nftOf(offered);
  const terms = listed
    ? listingTerms(offerer, offered, listed, items)
    : offerTerms(offerer, offered, items);
  rule(terms.fees.every((item) => item.recipient !== offerer));
  const feeWei = terms.fees.reduce((sum, item) => sum + item.startAmount, 0n);
  rule(
    feeWei * 10_000n <= MAX_FEE_BPS * terms.totalWei && feeWei < terms.totalWei
  );
  return {
    action: terms.action,
    collection: terms.collection,
    tokenId: terms.nft.identifierOrCriteria,
    quantity: terms.nft.startAmount,
    currency: terms.currency,
    totalWei: terms.totalWei,
    sellerWei: terms.totalWei - feeWei,
    fees: terms.fees.map((item) => ({
      recipient: item.recipient ?? MARKET_ZERO,
      amountWei: item.startAmount,
    })),
    orderType,
    startTime,
    endTime,
  };
}

type CheckedOrder =
  | { readonly ok: true; readonly value: MarketOrder }
  | { readonly ok: false; readonly problem: "market-rule" | "wrong-wallet" };

/**
 * Checks a Seaport order signature's message for the signing wallet (the
 * caller has matched the exact domain and types) at `nowSeconds`, the
 * checker's clock. Never throws.
 */
export function checkMarketOrder(
  message: Readonly<Record<string, unknown>>,
  signer: string,
  nowSeconds: bigint
): CheckedOrder {
  try {
    return { ok: true, value: checkOrder(message, signer, nowSeconds) };
  } catch (error) {
    return {
      ok: false,
      problem:
        error instanceof Refusal && error.message === "wrong-wallet"
          ? "wrong-wallet"
          : MARKET_RULE,
    };
  }
}
