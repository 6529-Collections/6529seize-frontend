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
 * of the sender's own orders. *
 * List and offer (a Seaport `OrderComponents` signature, exact domain and
 * types): made by the signing wallet, through the OpenSea conduit, with
 * the zone rule, fixed amounts (no auctions) and one currency. A listing
 * offers one table NFT and pays the signer first; an offer gives WETH (at
 * most `maxSpendWei`) for one exact table NFT delivered to the signer.
 * Fees are at most `maxFeeBps` of the price and the order runs at most
 * `maxOrderSeconds`.
 *
 * Accept (fill one WETH offer for a table NFT, `fulfillAdvancedOrder`):
 * value 0, the WETH comes to the sender, the bidder is someone else and
 * receives the NFT, fees are WETH and at most `maxFeeBps` of the offer, an
 * exact fraction, and for a collection offer one criteria resolver whose
 * proof leads to the order's root (or none, for any token).
 *
 * Approve (a call to WETH or a table collection whose spender or operator
 * is the OpenSea conduit; any other approval stays with the transaction
 * allow-list, which refuses it): WETH `approve` for 1 wei to `maxSpendWei`
 * (never unlimited), an ERC-721 `approve` of one token, or an ERC-1155
 * `setApprovalForAll(conduit, true)`; value 0.
 */

import {
  concat,
  decodeFunctionData,
  encodeFunctionData,
  type Hex,
  keccak256,
  parseAbi,
  toFunctionSelector,
  toHex,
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
import type { MarketOrder } from "./order";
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

export interface MarketFee {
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

/** A checked sale into an offer: every value comes from the calldata. */
interface MarketAccept {
  readonly action: "accept";
  readonly collection: MarketCollection;
  /** The token the sender gives. */
  readonly tokenId: bigint;
  readonly quantity: bigint;
  readonly currency: MarketCurrency;
  /** The offer's amount for this fill. */
  readonly totalWei: bigint;
  /** What the sender receives after fees. */
  readonly sellerWei: bigint;
  readonly fees: readonly MarketFee[];
  /** The offer's maker, who receives the NFT. */
  readonly buyer: string;
  readonly orderType: number;
  readonly startTime: bigint;
  readonly endTime: bigint;
  /** A collection (criteria) offer, filled with the token above. */
  readonly criteria: boolean;
}

/** A checked approval for the OpenSea conduit. */
interface MarketApproval {
  readonly action: "approve";
  /** WETH up to an amount, one ERC-721 token, or a whole ERC-1155 collection. */
  readonly kind: "currency" | "token" | "collection";
  /** The approved contract: WETH or a table collection. */
  readonly contract: string;
  /** The WETH amount (currency), else 0. */
  readonly amountWei: bigint;
  /** The token (token), else 0. */
  readonly tokenId: bigint;
}

export type MarketTrade =
  | MarketBuy
  | MarketCancel
  | MarketOrder
  | MarketApproval
  | MarketAccept;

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
const APPROVE_SELECTOR = toFunctionSelector(MARKET_FUNCTIONS.approve);
const APPROVE_ALL_SELECTOR = toFunctionSelector(MARKET_FUNCTIONS.approveAll);
const APPROVAL_ABI = parseAbi([
  "function approve(address spender, uint256 amount)",
  "function setApprovalForAll(address operator, bool approved)",
]);
/** The conduit as the first argument word of an approval. */
const CONDUIT_WORD = `000000000000000000000000${MARKET_CONDUIT.slice(2)}`;
const BURN = "0x000000000000000000000000000000000000dead";
export const MAX_SPEND = BigInt(MARKET_LIMITS.maxSpendWei);
const MAX_COPIES = BigInt(MARKET_LIMITS.maxCopies);

export class Refusal extends Error {}

export const MARKET_RULE = "market-rule";

export function rule(condition: unknown): asserts condition {
  if (!Boolean(condition)) throw new Refusal(MARKET_RULE);
}

export const lower = (value: string): string => value.toLowerCase();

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
export const MAX_ORDER_AMOUNT = 2n ** 100n;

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
          item.startAmount < MAX_ORDER_AMOUNT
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
      offered.startAmount < MAX_ORDER_AMOUNT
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

export const MAX_FEE_BPS = BigInt(MARKET_LIMITS.maxFeeBps);
/** The root a criteria proof leads to from a token (sorted pairs, as Seaport). */
function criteriaRoot(tokenId: bigint, proof: readonly Hex[]): bigint {
  let hash = keccak256(toHex(tokenId, { size: 32 }));
  for (const sibling of proof) {
    hash = keccak256(
      concat(
        BigInt(hash) <= BigInt(sibling) ? [hash, sibling] : [sibling, hash]
      )
    );
  }
  return BigInt(hash);
}

interface DecodedItem {
  readonly itemType: number;
  readonly token: string;
  readonly identifierOrCriteria: bigint;
  readonly startAmount: bigint;
  readonly endAmount: bigint;
  readonly recipient: string;
}

/** A decoded WETH payment: identifier 0, fixed amount above 0 and below the bound. */
function isWethPayment(item: DecodedItem): boolean {
  return (
    item.itemType === 1 &&
    lower(item.token) === MARKET_WETH &&
    item.identifierOrCriteria === 0n &&
    item.startAmount === item.endAmount &&
    item.startAmount > 0n &&
    item.startAmount < MAX_ORDER_AMOUNT &&
    lower(item.recipient) !== MARKET_ZERO
  );
}

/** The token a sale gives: exact, or the criteria resolver's (proof checked). */
function acceptedToken(
  wanted: DecodedItem,
  criteria: boolean,
  resolvers: readonly {
    readonly orderIndex: bigint;
    readonly side: number;
    readonly index: bigint;
    readonly identifier: bigint;
    readonly criteriaProof: readonly Hex[];
  }[]
): bigint {
  if (!criteria) {
    rule(resolvers.length === 0);
    return wanted.identifierOrCriteria;
  }
  rule(resolvers.length === 1);
  const resolver = resolvers[0]!;
  rule(
    resolver.orderIndex === 0n &&
      resolver.side === 1 &&
      resolver.index === 0n &&
      resolver.criteriaProof.length <= 32
  );
  const root = wanted.identifierOrCriteria;
  rule(
    root === 0n
      ? resolver.criteriaProof.length === 0
      : criteriaRoot(resolver.identifier, resolver.criteriaProof) === root
  );
  return resolver.identifier;
}

function checkAccept(tx: MarketTransaction): MarketAccept {
  const decoded = decodeFunctionData({ abi: MARKET_ABI, data: tx.data });
  rule(decoded.functionName === "fulfillAdvancedOrder");
  rule(lower(encodeFunctionData({ abi: MARKET_ABI, ...decoded })) === tx.data);
  const [advanced, resolvers, fulfillerConduitKey, recipient] = decoded.args;
  const order = advanced.parameters;
  const from = lower(tx.from);
  // Who and where: the WETH comes to the sender, the NFT goes to the bidder.
  rule(tx.value === 0n);
  rule(lower(fulfillerConduitKey) === MARKET_CONDUIT_KEY);
  rule(lower(recipient) === from);
  const buyer = lower(order.offerer);
  rule(buyer !== MARKET_ZERO && buyer !== from);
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
  // The offer: WETH.
  const offered = order.offer[0]!;
  rule(
    offered.itemType === 1 &&
      lower(offered.token) === MARKET_WETH &&
      offered.identifierOrCriteria === 0n &&
      offered.startAmount === offered.endAmount &&
      offered.startAmount > 0n &&
      offered.startAmount < MAX_ORDER_AMOUNT
  );
  // What it asks for: a table NFT (or any of a set) for the bidder, then WETH fees.
  const wanted = order.consideration[0]!;
  const collection = MARKET_COLLECTIONS.find(
    (item) => item.address === lower(wanted.token)
  );
  rule(collection);
  const criteria = wanted.itemType === collection.itemType + 2;
  rule(wanted.itemType === collection.itemType || criteria);
  rule(
    wanted.startAmount === wanted.endAmount &&
      wanted.startAmount > 0n &&
      wanted.startAmount <= copyLimit(collection) &&
      lower(wanted.recipient) === buyer
  );
  const fees = order.consideration.slice(1);
  rule(
    fees.every((item) => isWethPayment(item) && lower(item.recipient) !== from)
  );
  const tokenId = acceptedToken(wanted, criteria, resolvers);
  // An exact fraction of the offer.
  const { numerator, denominator } = advanced;
  rule(numerator > 0n && numerator <= denominator);
  rule(denominator <= wanted.startAmount);
  rule(order.orderType % 2 === 1 || numerator === denominator);
  const quantity = scale(wanted.startAmount, numerator, denominator);
  const totalWei = scale(offered.startAmount, numerator, denominator);
  const feeAmounts = fees.map((item) =>
    scale(item.startAmount, numerator, denominator)
  );
  const feeWei = feeAmounts.reduce((sum, amount) => sum + amount, 0n);
  rule(feeWei * 10_000n <= MAX_FEE_BPS * totalWei && feeWei < totalWei);
  rule(isSignatureLength(hexBytes(advanced.signature)));
  const extra = hexBytes(advanced.extraData);
  rule(
    order.orderType >= 2
      ? extra > 0 && extra <= MARKET_LIMITS.maxExtraDataBytes
      : extra === 0
  );
  return {
    action: "accept",
    collection,
    tokenId,
    quantity,
    currency: MARKET_CURRENCIES.find((item) => item.symbol === "WETH")!,
    totalWei,
    sellerWei: totalWei - feeWei,
    fees: fees.map((item, index) => ({
      recipient: lower(item.recipient),
      amountWei: feeAmounts[index]!,
    })),
    buyer,
    orderType: order.orderType,
    startTime: order.startTime,
    endTime: order.endTime,
    criteria,
  };
}

/** A fill: a sale into a WETH offer when the order offers WETH, else a buy. */
function checkFulfil(tx: MarketTransaction): MarketBuy | MarketAccept {
  const decoded = decodeFunctionData({ abi: MARKET_ABI, data: tx.data });
  rule(decoded.functionName === "fulfillAdvancedOrder");
  const offered = decoded.args[0].parameters.offer[0];
  return offered?.itemType === 1 ? checkAccept(tx) : checkBuy(tx);
}

/**
 * Whether a call is an approval for the conduit on WETH or a table
 * collection (the market checks it); any other approval is left to the
 * transaction allow-list.
 */
function isConduitApproval(to: string, data: Hex): boolean {
  const target = lower(to);
  const selector = data.slice(0, 10);
  return (
    (target === MARKET_WETH ||
      MARKET_COLLECTIONS.some((item) => item.address === target)) &&
    (selector === APPROVE_SELECTOR || selector === APPROVE_ALL_SELECTOR) &&
    data.slice(10, 74) === CONDUIT_WORD
  );
}

function checkApproval(tx: MarketTransaction): MarketApproval {
  const decoded = decodeFunctionData({ abi: APPROVAL_ABI, data: tx.data });
  rule(
    lower(encodeFunctionData({ abi: APPROVAL_ABI, ...decoded })) === tx.data
  );
  rule(tx.value === 0n && lower(decoded.args[0]) === MARKET_CONDUIT);
  const contract = lower(tx.to);
  const collection = MARKET_COLLECTIONS.find(
    (item) => item.address === contract
  );
  if (decoded.functionName === "setApprovalForAll") {
    // All of an ERC-1155 collection (listing several copies needs it).
    rule(collection?.standard === "erc1155" && decoded.args[1] === true);
    return {
      action: "approve",
      kind: "collection",
      contract,
      amountWei: 0n,
      tokenId: 0n,
    };
  }
  const amount = decoded.args[1];
  if (contract === MARKET_WETH) {
    // A WETH amount, never unlimited.
    rule(amount > 0n && amount <= MAX_SPEND);
    return {
      action: "approve",
      kind: "currency",
      contract,
      amountWei: amount,
      tokenId: 0n,
    };
  }
  // One ERC-721 token.
  rule(collection?.standard === "erc721");
  return {
    action: "approve",
    kind: "token",
    contract,
    amountWei: 0n,
    tokenId: amount,
  };
}

/** Each listed Seaport function's check, by selector. */
const CHECKS: ReadonlyMap<string, (tx: MarketTransaction) => MarketTrade> =
  new Map<string, (tx: MarketTransaction) => MarketTrade>([
    [BUY_SELECTOR, checkFulfil],
    [CANCEL_SELECTOR, checkCancel],
  ]);

/**
 * True when the market checks the transaction: a call to Seaport, or an
 * approval for the conduit on WETH or a table collection, on the market's
 * chain.
 */
export function isMarketTransaction(
  to: string,
  data: Hex,
  chainId: number
): boolean {
  return (
    chainId === MARKET_CHAIN_ID &&
    (lower(to) === MARKET_SEAPORT || isConduitApproval(to, data))
  );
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
  if (!isMarketTransaction(tx.to, tx.data, chainId)) {
    return { ok: false, problem: "unknown-transaction" };
  }
  if (isConduitApproval(tx.to, tx.data)) {
    try {
      return { ok: true, value: checkApproval(tx) };
    } catch {
      return { ok: false, problem: MARKET_RULE };
    }
  }
  const check = CHECKS.get(tx.data.slice(0, 10));
  if (check === undefined) return { ok: false, problem: "unknown-transaction" };
  try {
    return { ok: true, value: check(tx) };
  } catch {
    return { ok: false, problem: MARKET_RULE };
  }
}
