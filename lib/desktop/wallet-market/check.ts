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
 * Approve (a call to WETH or a table collection whose spender or operator
 * is the OpenSea conduit; any other approval stays with the transaction
 * allow-list, which refuses it): WETH `approve` for 1 wei to `maxSpendWei`
 * (never unlimited), an ERC-721 `approve` of one token, or an ERC-1155
 * `setApprovalForAll(conduit, true)`; value 0.
 */

import {
  decodeFunctionData,
  encodeFunctionData,
  type Hex,
  parseAbi,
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

/** A checked listing or offer signature: every value comes from the order. */
interface MarketOrder {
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
  | MarketApproval;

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
const MAX_SPEND = BigInt(MARKET_LIMITS.maxSpendWei);
const MAX_COPIES = BigInt(MARKET_LIMITS.maxCopies);

class Refusal extends Error {}

const MARKET_RULE = "market-rule";

function rule(condition: unknown): asserts condition {
  if (!Boolean(condition)) throw new Refusal(MARKET_RULE);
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

/** Payment amounts in an order stay below 2^120 (so 16 of them add up exactly on both sides). */
const MAX_ORDER_AMOUNT = 2n ** 120n;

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

const MAX_FEE_BPS = BigInt(MARKET_LIMITS.maxFeeBps);
const MAX_ORDER_SECONDS = BigInt(MARKET_LIMITS.maxOrderSeconds);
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
function checkOrder(message: Json, signer: string): MarketOrder {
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
  | { readonly ok: true; readonly value: MarketTrade }
  | { readonly ok: false; readonly problem: "market-rule" | "wrong-wallet" };

/**
 * Checks a Seaport order signature's message for the signing wallet (the
 * caller has matched the exact domain and types). Never throws.
 */
export function checkMarketOrder(
  message: Readonly<Record<string, unknown>>,
  signer: string
): CheckedOrder {
  try {
    return { ok: true, value: checkOrder(message, signer) };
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
    [BUY_SELECTOR, checkBuy],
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
