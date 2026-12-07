/**
 * Shared test vectors for trades through 6529 Desktop. The website test
 * checks every vector against `checkMarketTransaction`; 6529 Desktop dumps
 * the same list (`buildMarketVectors()`, with the website's verdicts) and
 * checks its own rules against it, so both sides accept and refuse the
 * same calls.
 *
 * Addresses are public development accounts and placeholders; nothing here
 * is a real user's data or a real order.
 */

import { encodeFunctionData, type Hex, numberToHex } from "viem";
import {
  MARKET_ABI,
  MARKET_CONDUIT_KEY,
  MARKET_SEAPORT,
  MARKET_WETH,
  MARKET_ZERO,
  MARKET_ZERO_HASH,
  MARKET_ZONE,
} from "@/components/collect/market-validation";
import {
  checkMarketTransaction,
  type MarketTrade,
} from "@/lib/desktop/wallet-market/check";

/** Public development account (Hardhat/Anvil account 0), the buyer. */
export const MARKET_VECTOR_FROM = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
const SELLER = "0x1111111111111111111111111111111111111111";
const FRIEND = "0x2222222222222222222222222222222222222222";
const MARKETPLACE_FEE = "0x0000a26b00c1f0df003000390027140000faa719";
const CREATOR = "0x3333333333333333333333333333333333333333";
const OTHER_NFT = "0x4444444444444444444444444444444444444444";
const OTHER_TOKEN = "0x5555555555555555555555555555555555555555";
const BURN = "0x000000000000000000000000000000000000dead";
const MEMES = "0x33fd426905f149f8376e227d0c9d3340aad17af1";
const GRADIENT = "0x0c58ef43ff3032005e472cb5709f8908acb00205";
const SEPOLIA = 11_155_111;
const ETH = 10n ** 18n;

interface Item {
  itemType: number;
  token: Hex;
  identifierOrCriteria: bigint;
  startAmount: bigint;
  endAmount: bigint;
}
interface ConsiderationItem extends Item {
  recipient: Hex;
}
interface Order {
  offerer: Hex;
  zone: Hex;
  offer: Item[];
  consideration: ConsiderationItem[];
  orderType: number;
  startTime: bigint;
  endTime: bigint;
  zoneHash: Hex;
  salt: bigint;
  conduitKey: Hex;
  totalOriginalConsiderationItems: bigint;
}
interface Fill {
  parameters: Order;
  numerator: bigint;
  denominator: bigint;
  signature: Hex;
  extraData: Hex;
  resolvers: {
    orderIndex: bigint;
    side: number;
    index: bigint;
    identifier: bigint;
    criteriaProof: Hex[];
  }[];
  fulfillerConduitKey: Hex;
  recipient: Hex;
  value: bigint;
}

const h = (value: string): Hex => value as Hex;
const SIGNATURE = h(`0x${"11".repeat(32)}${"22".repeat(32)}1b`);
const ZONE_DATA = h(
  `0x00${"ab".repeat(20)}${"00".repeat(8)}${"cd".repeat(64)}`
);

function pay(
  amount: bigint,
  recipient: string,
  currency: "ETH" | "WETH" = "ETH"
): ConsiderationItem {
  return {
    itemType: currency === "ETH" ? 0 : 1,
    token: h(currency === "ETH" ? MARKET_ZERO : MARKET_WETH),
    identifierOrCriteria: 0n,
    startAmount: amount,
    endAmount: amount,
    recipient: h(recipient),
  };
}

/** A restricted (signed-zone) listing of 6529 Gradient #42 for 1 ETH. */
function gradientListing(): Fill {
  const consideration = [
    pay((ETH * 92n) / 100n, SELLER),
    pay(ETH / 100n, MARKETPLACE_FEE),
    pay((ETH * 7n) / 100n, CREATOR),
  ];
  return {
    parameters: {
      offerer: h(SELLER),
      zone: h(MARKET_ZONE),
      offer: [
        {
          itemType: 2,
          token: h(GRADIENT),
          identifierOrCriteria: 42n,
          startAmount: 1n,
          endAmount: 1n,
        },
      ],
      consideration,
      orderType: 2,
      startTime: 1_800_000_000n,
      endTime: 1_802_592_000n,
      zoneHash: h(MARKET_ZERO_HASH),
      salt: 77n,
      conduitKey: h(MARKET_CONDUIT_KEY),
      totalOriginalConsiderationItems: BigInt(consideration.length),
    },
    numerator: 1n,
    denominator: 1n,
    signature: SIGNATURE,
    extraData: ZONE_DATA,
    resolvers: [],
    fulfillerConduitKey: h(MARKET_CONDUIT_KEY),
    recipient: h(MARKET_VECTOR_FROM),
    value: ETH,
  };
}

/** An open, partial-fill listing of 5 copies of The Memes #7 at 0.05 ETH each; buys 2. */
function memesListing(): Fill {
  const consideration = [
    pay(230_000_000_000_000_000n, SELLER),
    pay(2_500_000_000_000_000n, MARKETPLACE_FEE),
    pay(17_500_000_000_000_000n, CREATOR),
  ];
  return {
    parameters: {
      offerer: h(SELLER),
      zone: h(MARKET_ZERO),
      offer: [
        {
          itemType: 3,
          token: h(MEMES),
          identifierOrCriteria: 7n,
          startAmount: 5n,
          endAmount: 5n,
        },
      ],
      consideration,
      orderType: 1,
      startTime: 1_800_000_000n,
      endTime: 1_800_604_800n,
      zoneHash: h(MARKET_ZERO_HASH),
      salt: 5n,
      conduitKey: h(MARKET_CONDUIT_KEY),
      totalOriginalConsiderationItems: BigInt(consideration.length),
    },
    numerator: 2n,
    denominator: 5n,
    signature: SIGNATURE,
    extraData: h("0x"),
    resolvers: [],
    fulfillerConduitKey: h(MARKET_CONDUIT_KEY),
    recipient: h(MARKET_VECTOR_FROM),
    value: 100_000_000_000_000_000n,
  };
}

type Edit = (fill: Fill) => void;

function build(base: () => Fill, edit?: Edit) {
  const fill = base();
  edit?.(fill);
  const data = encodeFunctionData({
    abi: MARKET_ABI,
    functionName: "fulfillAdvancedOrder",
    args: [
      {
        parameters: fill.parameters,
        numerator: fill.numerator,
        denominator: fill.denominator,
        signature: fill.signature,
        extraData: fill.extraData,
      },
      fill.resolvers,
      fill.fulfillerConduitKey,
      fill.recipient,
    ],
  });
  return {
    from: MARKET_VECTOR_FROM,
    to: MARKET_SEAPORT,
    data,
    value: numberToHex(fill.value),
  };
}

/** The total of a listing as built, for edits that keep value in step. */
function total(fill: Fill): bigint {
  return fill.parameters.consideration.reduce(
    (sum, item) => sum + (item.startAmount * fill.numerator) / fill.denominator,
    0n
  );
}

const fee = (fill: Fill, index: number): ConsiderationItem =>
  fill.parameters.consideration[index]!;

interface Case {
  readonly name: string;
  readonly chainId?: number;
  readonly tx: ReturnType<typeof build>;
}

function cases(): Case[] {
  const c = (
    name: string,
    base: () => Fill,
    edit?: Edit,
    chainId?: number
  ) => ({
    name,
    tx: build(base, edit),
    ...(chainId === undefined ? {} : { chainId }),
  });
  return [
    c("buy-gradient-eth", gradientListing),
    c("buy-memes-partial", memesListing),
    c("buy-memes-whole-listing", memesListing, (f) => {
      f.numerator = 1n;
      f.denominator = 1n;
      f.value = total(f);
    }),
    c("buy-weth-listing", gradientListing, (f) => {
      f.parameters.consideration = f.parameters.consideration.map((item) =>
        pay(item.startAmount, item.recipient, "WETH")
      );
      f.value = 0n;
    }),
    c("buy-for-another-wallet", gradientListing, (f) => {
      f.recipient = h(FRIEND);
    }),
    c("buy-bulk-signature", gradientListing, (f) => {
      f.signature = h(`${SIGNATURE}000003${"ee".repeat(32 * 3)}`);
    }),
    c("buy-at-spend-cap", gradientListing, (f) => {
      f.parameters.consideration = [pay(10n * ETH, SELLER)];
      f.parameters.totalOriginalConsiderationItems = 1n;
      f.value = 10n * ETH;
    }),
    c("buy-seller-conduit-zero", gradientListing, (f) => {
      f.parameters.conduitKey = h(MARKET_ZERO_HASH);
    }),
    // Refused by the market rules.
    c("over-spend-cap", gradientListing, (f) => {
      f.parameters.consideration = [pay(10n * ETH + 1n, SELLER)];
      f.parameters.totalOriginalConsiderationItems = 1n;
      f.value = 10n * ETH + 1n;
    }),
    c("value-short", gradientListing, (f) => {
      f.value = ETH - 1n;
    }),
    c("value-extra", gradientListing, (f) => {
      f.value = ETH + 1n;
    }),
    c("weth-with-value", gradientListing, (f) => {
      f.parameters.consideration = f.parameters.consideration.map((item) =>
        pay(item.startAmount, item.recipient, "WETH")
      );
      f.value = ETH;
    }),
    c("mixed-currencies", gradientListing, (f) => {
      f.parameters.consideration[2] = pay(
        fee(f, 2).startAmount,
        CREATOR,
        "WETH"
      );
      f.value = (ETH * 93n) / 100n;
    }),
    c("other-currency", gradientListing, (f) => {
      f.parameters.consideration = f.parameters.consideration.map((item) => ({
        ...item,
        itemType: 1,
        token: h(OTHER_TOKEN),
      }));
      f.value = 0n;
    }),
    c("tip-added", gradientListing, (f) => {
      f.parameters.consideration.push(pay(ETH / 100n, FRIEND));
      f.value = total(f);
    }),
    c("dutch-auction-fee", gradientListing, (f) => {
      fee(f, 1).endAmount = ETH / 50n;
    }),
    c("zero-fee", gradientListing, (f) => {
      fee(f, 1).startAmount = 0n;
      fee(f, 1).endAmount = 0n;
      f.value = total(f);
    }),
    c("fee-to-zero-address", gradientListing, (f) => {
      fee(f, 1).recipient = h(MARKET_ZERO);
    }),
    c("seller-not-paid-first", gradientListing, (f) => {
      fee(f, 0).recipient = h(CREATOR);
    }),
    c("criteria-resolver", gradientListing, (f) => {
      f.resolvers = [
        {
          orderIndex: 0n,
          side: 0,
          index: 0n,
          identifier: 42n,
          criteriaProof: [],
        },
      ];
    }),
    c("fulfiller-conduit-zero", gradientListing, (f) => {
      f.fulfillerConduitKey = h(MARKET_ZERO_HASH);
    }),
    c("seller-conduit-unknown", gradientListing, (f) => {
      f.parameters.conduitKey = h(`0x${"12".repeat(32)}`);
    }),
    c("unknown-collection", gradientListing, (f) => {
      f.parameters.offer[0]!.token = h(OTHER_NFT);
    }),
    c("wrong-item-type", gradientListing, (f) => {
      f.parameters.offer[0]!.itemType = 3;
    }),
    c("criteria-listing", gradientListing, (f) => {
      f.parameters.offer[0]!.itemType = 4;
      f.parameters.offer[0]!.identifierOrCriteria = 0n;
    }),
    c("erc721-two-copies", gradientListing, (f) => {
      f.parameters.offer[0]!.startAmount = 2n;
      f.parameters.offer[0]!.endAmount = 2n;
    }),
    c("too-many-copies", memesListing, (f) => {
      f.parameters.offer[0]!.startAmount = 100_001n;
      f.parameters.offer[0]!.endAmount = 100_001n;
      f.numerator = 1n;
      f.denominator = 1n;
      f.value = total(f);
    }),
    c("two-offer-items", gradientListing, (f) => {
      f.parameters.offer.push({
        ...f.parameters.offer[0]!,
        identifierOrCriteria: 43n,
      });
    }),
    c("own-listing", gradientListing, (f) => {
      f.parameters.offerer = h(MARKET_VECTOR_FROM);
      fee(f, 0).recipient = h(MARKET_VECTOR_FROM);
    }),
    c("recipient-zero", gradientListing, (f) => {
      f.recipient = h(MARKET_ZERO);
    }),
    c("recipient-burn", gradientListing, (f) => {
      f.recipient = h(BURN);
    }),
    c("recipient-collection", gradientListing, (f) => {
      f.recipient = h(GRADIENT);
    }),
    c("recipient-seaport", gradientListing, (f) => {
      f.recipient = h(MARKET_SEAPORT);
    }),
    c("partial-on-full-order", memesListing, (f) => {
      f.parameters.orderType = 0;
    }),
    c("inexact-fraction", memesListing, (f) => {
      fee(f, 1).startAmount += 1n;
      fee(f, 1).endAmount += 1n;
      f.value = total(f);
    }),
    c("fraction-over-one", memesListing, (f) => {
      f.numerator = 6n;
      f.denominator = 5n;
      f.value = total(f);
    }),
    c("restricted-without-zone", gradientListing, (f) => {
      f.parameters.zone = h(MARKET_ZERO);
    }),
    c("open-order-with-zone", memesListing, (f) => {
      f.parameters.zone = h(MARKET_ZONE);
    }),
    c("zone-hash-set", gradientListing, (f) => {
      f.parameters.zoneHash = h(`0x${"01".repeat(32)}`);
    }),
    c("open-order-extra-data", memesListing, (f) => {
      f.extraData = h("0x01");
    }),
    c("restricted-without-extra-data", gradientListing, (f) => {
      f.extraData = h("0x");
    }),
    c("extra-data-too-long", gradientListing, (f) => {
      f.extraData = h(`0x${"ab".repeat(513)}`);
    }),
    c("signature-66-bytes", gradientListing, (f) => {
      f.signature = h(`${SIGNATURE}00`);
    }),
    c("signature-empty", gradientListing, (f) => {
      f.signature = h("0x");
    }),
    c("bulk-proof-too-deep", gradientListing, (f) => {
      f.signature = h(`${SIGNATURE}000003${"ee".repeat(32 * 25)}`);
    }),
    c("ended-before-start", gradientListing, (f) => {
      f.parameters.endTime = f.parameters.startTime;
    }),
    c("seventeen-items", gradientListing, (f) => {
      const items = Array.from({ length: 16 }, () => pay(ETH / 1000n, CREATOR));
      f.parameters.consideration = [pay(ETH / 2n, SELLER), ...items];
      f.parameters.totalOriginalConsiderationItems = 17n;
      f.value = total(f);
    }),
    // Not a trade the table lists.
    c("seaport-on-sepolia", gradientListing, undefined, SEPOLIA),
  ];
}

type Components = Omit<Order, "totalOriginalConsiderationItems"> & {
  counter: bigint;
};

/** The sender's own listing of 6529 Gradient #42 for 1 ETH, as signed. */
function ownListing(): Components {
  const { totalOriginalConsiderationItems: _total, ...order } =
    gradientListing().parameters;
  return {
    ...order,
    offerer: h(MARKET_VECTOR_FROM),
    consideration: order.consideration.map((item, index) =>
      index === 0 ? { ...item, recipient: h(MARKET_VECTOR_FROM) } : item
    ),
    counter: 0n,
  };
}

/** The sender's own offer of 0.5 WETH for The Memes #7. */
function ownOffer(): Components {
  const { totalOriginalConsiderationItems: _total, ...order } =
    gradientListing().parameters;
  return {
    ...order,
    offerer: h(MARKET_VECTOR_FROM),
    offer: [pay(ETH / 2n, MARKET_VECTOR_FROM, "WETH")].map(
      ({ recipient: _recipient, ...item }) => item
    ),
    consideration: [
      {
        itemType: 3,
        token: h(MEMES),
        identifierOrCriteria: 7n,
        startAmount: 1n,
        endAmount: 1n,
        recipient: h(MARKET_VECTOR_FROM),
      },
      pay(ETH / 200n, MARKETPLACE_FEE, "WETH"),
    ],
    counter: 3n,
  };
}

function cancelTx(orders: Components[], value = 0n) {
  return {
    from: MARKET_VECTOR_FROM,
    to: MARKET_SEAPORT,
    data: encodeFunctionData({
      abi: MARKET_ABI,
      functionName: "cancel",
      args: [orders],
    }),
    value: numberToHex(value),
  };
}

function cancelCases(): Case[] {
  const c = (
    name: string,
    base: () => Components,
    edit?: (order: Components) => void,
    value?: bigint
  ): Case => {
    const order = base();
    edit?.(order);
    return { name, tx: cancelTx([order], value) };
  };
  return [
    c("cancel-listing", ownListing),
    c("cancel-weth-listing", ownListing, (o) => {
      o.consideration = o.consideration.map((item) =>
        pay(item.startAmount, item.recipient, "WETH")
      );
    }),
    c("cancel-offer", ownOffer),
    { name: "cancel-two-orders", tx: cancelTx([ownListing(), ownOffer()]) },
    { name: "cancel-no-orders", tx: cancelTx([]) },
    c("cancel-other-offerer", ownListing, (o) => {
      o.offerer = h(SELLER);
    }),
    c("cancel-with-value", ownListing, undefined, 1n),
    c("cancel-unknown-collection", ownListing, (o) => {
      o.offer[0]!.token = h(OTHER_NFT);
    }),
    c("cancel-auction-listing", ownListing, (o) => {
      o.consideration[1]!.endAmount = 1n;
    }),
    c("cancel-mixed-currency-listing", ownListing, (o) => {
      o.consideration[2] = pay(
        o.consideration[2]!.startAmount,
        CREATOR,
        "WETH"
      );
    }),
    c("cancel-seventeen-items", ownListing, (o) => {
      o.consideration = [
        ...o.consideration,
        ...Array.from({ length: 14 }, () => pay(1n, CREATOR)),
      ];
    }),
    c("cancel-huge-amount", ownListing, (o) => {
      o.consideration[1]!.startAmount = 2n ** 120n;
      o.consideration[1]!.endAmount = 2n ** 120n;
    }),
    c("cancel-erc721-two-copies", ownListing, (o) => {
      o.offer[0]!.startAmount = 2n;
      o.offer[0]!.endAmount = 2n;
    }),
    c("cancel-offer-in-eth", ownOffer, (o) => {
      o.offer[0] = { ...o.offer[0]!, itemType: 0, token: h(MARKET_ZERO) };
    }),
    c("cancel-criteria-offer", ownOffer, (o) => {
      o.consideration[0] = {
        ...o.consideration[0]!,
        itemType: 5,
        identifierOrCriteria: 0n,
      };
    }),
    {
      name: "cancel-not-strict",
      tx: (() => {
        const tx = cancelTx([ownListing()]);
        return { ...tx, data: h(`${tx.data}00`) };
      })(),
    },
  ];
}

/** Transactions that are not a listed Seaport function at all. */
function rawCases(): Case[] {
  const tx = (name: string, data: string, chainId?: number): Case => ({
    name,
    tx: {
      from: MARKET_VECTOR_FROM,
      to: MARKET_SEAPORT,
      data: h(data),
      value: "0x0",
    },
    ...(chainId === undefined ? {} : { chainId }),
  });
  const valid = build(gradientListing);
  return [
    tx("seaport-increment-counter", "0x5b34b966"),
    tx("cancel-malformed", `0xfd9f1e10${"00".repeat(32)}`),
    tx("seaport-empty-call", "0x"),
    {
      name: "non-strict-calldata",
      tx: { ...valid, data: h(`${valid.data}00`) },
    },
    {
      name: "truncated-calldata",
      tx: { ...valid, data: h(valid.data.slice(0, 200)) },
    },
  ];
}

const text = (value: bigint): string => value.toString();

/** A verdict as plain JSON (amounts as decimal strings). */
function verdict(trade: MarketTrade) {
  const common = {
    ok: true,
    action: trade.action,
    collection: trade.collection.address,
    tokenId: text(trade.tokenId),
    quantity: text(trade.quantity),
    currency: trade.currency.symbol,
    totalWei: text(trade.totalWei),
  };
  if (trade.action === "cancel") return { ...common, side: trade.side };
  return {
    ...common,
    sellerWei: text(trade.sellerWei),
    fees: trade.fees.map((item) => ({
      recipient: item.recipient,
      amountWei: text(item.amountWei),
    })),
    seller: trade.seller,
    recipient: trade.recipient,
    orderType: trade.orderType,
  };
}

/** Every vector with the website's verdict. */
export function buildMarketVectors() {
  return [...cases(), ...cancelCases(), ...rawCases()].map(
    ({ name, tx, chainId = 1 }) => {
      const checked = checkMarketTransaction(
        { ...tx, value: BigInt(tx.value) },
        chainId
      );
      return {
        name,
        chainId,
        tx,
        verdict: checked.ok
          ? verdict(checked.value)
          : { ok: false, problem: checked.problem },
      };
    }
  );
}
