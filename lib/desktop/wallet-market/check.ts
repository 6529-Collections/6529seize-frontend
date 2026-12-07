/**
 * Trades for 6529 Desktop: the checks a forwarded Seaport call must pass.
 * 6529 Desktop applies the same checks (`wallet/market.rs`) to the same
 * bytes; the shared vectors prove the two agree.
 *
 * Buy (fill one listing, `fulfillAdvancedOrder`): the calldata alone
 * says what is bought, for how much, from whom and for whom. The call
 * must decode strictly (encoding the decoded values gives the same bytes),
 * name a collection and currency from the table, carry no criteria, no
 * tips and no auction, pay the seller first, fill an exact fraction, and
 * send exactly the total in ETH (or nothing, when the listing is in WETH),
 * at most `maxSpendWei`.
 *
 * Cancel (`cancel`): exactly one order, made by the sender, a listing of a
 * table NFT or a WETH offer for one, value 0. Cancelling can only end one
 * of the sender's own orders.
 */

import {
  decodeFunctionData,
  encodeFunctionData,
  type Hex,
  toFunctionSelector,
} from "viem";
import {
  MARKET_ABI,
  MARKET_CONDUIT,
  MARKET_CONDUIT_KEY,
  MARKET_SEAPORT,
  MARKET_WETH,
  MARKET_ZERO,
  MARKET_ZERO_HASH,
  MARKET_ZONE,
} from "@/components/collect/market-validation";
import {
  MARKET_CHAIN_ID,
  MARKET_COLLECTIONS,
  MARKET_CURRENCIES,
  MARKET_FUNCTIONS,
  MARKET_LIMITS,
  type MarketCollection,
  type MarketCurrency,
} from "./table";

/** Why a transaction to Seaport is refused. */
type MarketProblem = "unknown-transaction" | "market-rule";

interface MarketFee {
  readonly recipient: string;
  /** What this fill pays the recipient, in wei. */
  readonly amountWei: bigint;
}

/** A checked buy: every value comes from the calldata. */
interface MarketBuy {
  readonly action: "buy";
  readonly collection: MarketCollection;
  readonly tokenId: bigint;
  /** Copies bought by this fill. */
  readonly quantity: bigint;
  readonly currency: MarketCurrency;
  /** Everything this fill pays: seller and fees. */
  readonly totalWei: bigint;
  /** What the seller receives. */
  readonly sellerWei: bigint;
  readonly fees: readonly MarketFee[];
  /** The listing's maker. */
  readonly seller: string;
  /** Where the NFT goes. */
  readonly recipient: string;
  /** Seaport order type 0-3 (odd: partial fills allowed). */
  readonly orderType: number;
  readonly startTime: bigint;
  readonly endTime: bigint;
}

/** A checked cancel of one of the sender's own orders. */
interface MarketCancel {
  readonly action: "cancel";
  /** What the order was: a listing (sells the NFT) or an offer (buys it). */
  readonly side: "listing" | "offer";
  readonly collection: MarketCollection;
  readonly tokenId: bigint;
  /** Copies the order covers. */
  readonly quantity: bigint;
  readonly currency: MarketCurrency;
  /** The listing's price or the offer's amount. */
  readonly totalWei: bigint;
}

export type MarketTrade = MarketBuy | MarketCancel;

type Checked =
  | { readonly ok: true; readonly value: MarketTrade }
  | { readonly ok: false; readonly problem: MarketProblem };

interface MarketTransaction {
  readonly from: string;
  readonly to: string;
  readonly data: Hex;
  readonly value: bigint;
}

const BUY_SELECTOR = toFunctionSelector(MARKET_FUNCTIONS.buy);
const CANCEL_SELECTOR = toFunctionSelector(MARKET_FUNCTIONS.cancel);
const BURN = "0x000000000000000000000000000000000000dead";
const MAX_SPEND = BigInt(MARKET_LIMITS.maxSpendWei);
const MAX_COPIES = BigInt(MARKET_LIMITS.maxCopies);

class Refusal extends Error {}

function rule(condition: unknown): asserts condition {
  if (!Boolean(condition)) throw new Refusal("market-rule");
}

const lower = (value: string): string => value.toLowerCase();

/** Addresses a buyer never sends an NFT to. */
function isForbiddenRecipient(address: string): boolean {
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
function isSignatureLength(bytes: number): boolean {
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

const hexBytes = (value: Hex): number => (value.length - 2) / 2;

/** `amount * numerator / denominator`, which must be exact. */
function scale(amount: bigint, numerator: bigint, denominator: bigint): bigint {
  const product = amount * numerator;
  rule(product % denominator === 0n);
  return product / denominator;
}

function checkBuy(tx: MarketTransaction): MarketBuy {
  const decoded = decodeFunctionData({ abi: MARKET_ABI, data: tx.data });
  rule(decoded.functionName === "fulfillAdvancedOrder");
  rule(lower(encodeFunctionData({ abi: MARKET_ABI, ...decoded })) === tx.data);
  const [advanced, resolvers, fulfillerConduitKey, recipient] = decoded.args;
  const order = advanced.parameters;
  const from = lower(tx.from);
  // Who and where.
  rule(resolvers.length === 0);
  rule(lower(fulfillerConduitKey) === MARKET_CONDUIT_KEY);
  rule(!isForbiddenRecipient(recipient));
  const seller = lower(order.offerer);
  rule(seller !== MARKET_ZERO && seller !== from);
  // The order's shape: one NFT for sale, the seller paid first, no tips.
  rule(order.orderType >= 0 && order.orderType <= 3);
  rule(
    lower(order.zone) === (order.orderType >= 2 ? MARKET_ZONE : MARKET_ZERO)
  );
  rule(lower(order.zoneHash) === MARKET_ZERO_HASH);
  rule(
    [MARKET_ZERO_HASH, MARKET_CONDUIT_KEY].includes(lower(order.conduitKey))
  );
  rule(order.startTime < order.endTime);
  rule(order.offer.length === 1);
  rule(
    order.consideration.length >= 1 &&
      order.consideration.length <= MARKET_LIMITS.maxFeeItems + 1
  );
  rule(
    order.totalOriginalConsiderationItems === BigInt(order.consideration.length)
  );
  const nft = order.offer[0]!;
  const collection = MARKET_COLLECTIONS.find(
    (item) => item.address === lower(nft.token)
  );
  rule(collection?.itemType === nft.itemType);
  rule(nft.startAmount === nft.endAmount && nft.startAmount > 0n);
  rule(
    collection.standard === "erc721"
      ? nft.startAmount === 1n
      : nft.startAmount <= MAX_COPIES
  );
  const first = order.consideration[0]!;
  const currency = MARKET_CURRENCIES.find(
    (item) => item.itemType === first.itemType
  );
  rule(currency);
  for (const item of order.consideration) {
    rule(
      item.itemType === currency.itemType &&
        lower(item.token) === currency.token &&
        item.identifierOrCriteria === 0n &&
        item.startAmount === item.endAmount &&
        item.startAmount > 0n &&
        lower(item.recipient) !== MARKET_ZERO
    );
  }
  rule(lower(first.recipient) === seller);
  // An exact fraction of the listing: whole copies, exact payments.
  const { numerator, denominator } = advanced;
  rule(numerator > 0n && numerator <= denominator);
  rule(denominator <= nft.startAmount);
  rule(order.orderType % 2 === 1 || numerator === denominator);
  const quantity = scale(nft.startAmount, numerator, denominator);
  const payments = order.consideration.map((item) =>
    scale(item.startAmount, numerator, denominator)
  );
  const totalWei = payments.reduce((sum, amount) => sum + amount, 0n);
  rule(totalWei <= MAX_SPEND);
  rule(tx.value === (currency.itemType === 0 ? totalWei : 0n));
  // A real listing signature, and the signed zone's data only where it applies.
  rule(isSignatureLength(hexBytes(advanced.signature)));
  const extra = hexBytes(advanced.extraData);
  rule(
    order.orderType >= 2
      ? extra > 0 && extra <= MARKET_LIMITS.maxExtraDataBytes
      : extra === 0
  );
  return {
    action: "buy",
    collection,
    tokenId: nft.identifierOrCriteria,
    quantity,
    currency,
    totalWei,
    sellerWei: payments[0]!,
    fees: order.consideration.slice(1).map((item, index) => ({
      recipient: lower(item.recipient),
      amountWei: payments[index + 1]!,
    })),
    seller,
    recipient: lower(recipient),
    orderType: order.orderType,
    startTime: order.startTime,
    endTime: order.endTime,
  };
}

interface OrderItem {
  readonly itemType: number;
  readonly token: string;
  readonly identifierOrCriteria: bigint;
  readonly startAmount: bigint;
  readonly endAmount: bigint;
}

/** The most copies an order may carry of a collection's token. */
const copyLimit = (collection: MarketCollection): bigint =>
  collection.standard === "erc721" ? 1n : MAX_COPIES;

/** A table NFT item: its collection, with a fixed amount. */
function nftOf(item: OrderItem | undefined): MarketCollection | undefined {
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

/** Amounts in an order being cancelled stay below 2^120 (so 16 of them add up exactly on both sides). */
const MAX_CANCEL_AMOUNT = 2n ** 120n;

function checkCancel(tx: MarketTransaction): MarketCancel {
  const decoded = decodeFunctionData({ abi: MARKET_ABI, data: tx.data });
  rule(decoded.functionName === "cancel");
  rule(lower(encodeFunctionData({ abi: MARKET_ABI, ...decoded })) === tx.data);
  rule(tx.value === 0n);
  const [orders] = decoded.args;
  rule(orders.length === 1);
  const order = orders[0]!;
  rule(lower(order.offerer) === lower(tx.from));
  rule(
    order.offer.length === 1 &&
      order.consideration.length >= 1 &&
      order.consideration.length <= MARKET_LIMITS.maxFeeItems + 1
  );
  const offered = order.offer[0]!;
  const asked = order.consideration[0]!;
  const listed = nftOf(offered);
  if (listed) {
    // A listing: the NFT for a price, all of it in one currency.
    const currency = MARKET_CURRENCIES.find(
      (item) => item.itemType === asked.itemType
    );
    rule(currency);
    for (const item of order.consideration)
      rule(
        item.itemType === currency.itemType &&
          lower(item.token) === currency.token &&
          item.startAmount === item.endAmount &&
          item.startAmount < MAX_CANCEL_AMOUNT
      );
    return {
      action: "cancel",
      side: "listing",
      collection: listed,
      tokenId: offered.identifierOrCriteria,
      quantity: offered.startAmount,
      currency,
      totalWei: order.consideration.reduce(
        (sum, item) => sum + item.startAmount,
        0n
      ),
    };
  }
  // An offer: WETH for one table NFT.
  const weth = MARKET_CURRENCIES.find((item) => item.symbol === "WETH")!;
  const wanted = nftOf(asked);
  rule(
    wanted &&
      offered.itemType === weth.itemType &&
      lower(offered.token) === weth.token &&
      offered.startAmount === offered.endAmount &&
      offered.startAmount < MAX_CANCEL_AMOUNT
  );
  return {
    action: "cancel",
    side: "offer",
    collection: wanted,
    tokenId: asked.identifierOrCriteria,
    quantity: asked.startAmount,
    currency: weth,
    totalWei: offered.startAmount,
  };
}

/** Each listed Seaport function's check, by selector. */
const CHECKS: ReadonlyMap<string, (tx: MarketTransaction) => MarketTrade> =
  new Map<string, (tx: MarketTransaction) => MarketTrade>([
    [BUY_SELECTOR, checkBuy],
    [CANCEL_SELECTOR, checkCancel],
  ]);

/** True when the transaction is a call to Seaport on the market's chain. */
export function isMarketTransaction(to: string, chainId: number): boolean {
  return chainId === MARKET_CHAIN_ID && lower(to) === MARKET_SEAPORT;
}

/**
 * Checks a transaction to Seaport. A function the table does not list is
 * `unknown-transaction`; a listed one whose call breaks a rule is
 * `market-rule`. Never throws.
 */
export function checkMarketTransaction(
  tx: MarketTransaction,
  chainId: number
): Checked {
  if (!isMarketTransaction(tx.to, chainId)) {
    return { ok: false, problem: "unknown-transaction" };
  }
  const check = CHECKS.get(tx.data.slice(0, 10));
  if (check === undefined) return { ok: false, problem: "unknown-transaction" };
  try {
    return { ok: true, value: check(tx) };
  } catch {
    return { ok: false, problem: "market-rule" };
  }
}
