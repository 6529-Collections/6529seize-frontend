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

import {
  concat,
  encodeFunctionData,
  getAddress,
  keccak256,
  parseAbi,
  toHex,
  getTypesForEIP712Domain,
  hashTypedData,
  type Hex,
  numberToHex,
  serializeTypedData,
} from "viem";
import {
  MARKET_ABI,
  MARKET_CONDUIT,
  MARKET_ORDER_TYPES,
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
import { MARKET_ORDER_DOMAIN } from "@/lib/desktop/wallet-market/table";
import { parseWalletRequest } from "@/lib/desktop/wallet-forwarding";
import { describeWalletRequest } from "@/lib/desktop/walletRequestDescribe";

/** Public development account (Hardhat/Anvil account 0), the buyer. */
export const MARKET_VECTOR_FROM = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
/** The clock the order vectors are checked at (seconds; 100 s after the orders start). */
export const MARKET_VECTOR_NOW = 1_800_000_100;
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
    c("recipient-conduit", gradientListing, (f) => {
      f.recipient = h(MARKET_CONDUIT);
    }),
    c("recipient-zone", gradientListing, (f) => {
      f.recipient = h(MARKET_ZONE);
    }),
    c("recipient-weth", gradientListing, (f) => {
      f.recipient = h(MARKET_WETH);
    }),
    c("numerator-zero", memesListing, (f) => {
      f.numerator = 0n;
      f.value = 0n;
    }),
    c("denominator-over-copies", memesListing, (f) => {
      f.numerator = 2n;
      f.denominator = 10n;
      f.value = total(f);
    }),
    c("total-original-over-count", gradientListing, (f) => {
      f.parameters.totalOriginalConsiderationItems = 4n;
    }),
    c("seller-zero", gradientListing, (f) => {
      f.parameters.offerer = h(MARKET_ZERO);
      fee(f, 0).recipient = h(MARKET_ZERO);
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

/** A restricted WETH offer from another wallet: 0.5 WETH for 6529 Gradient #42 (1 % and 6.9 % fees). */
function gradientOffer(): Fill {
  const consideration = [
    {
      itemType: 2,
      token: h(GRADIENT),
      identifierOrCriteria: 42n,
      startAmount: 1n,
      endAmount: 1n,
      recipient: h(SELLER),
    },
    pay(5_000_000_000_000_000n, MARKETPLACE_FEE, "WETH"),
    pay(34_500_000_000_000_000n, CREATOR, "WETH"),
  ];
  return {
    parameters: {
      offerer: h(SELLER),
      zone: h(MARKET_ZONE),
      offer: [
        {
          itemType: 1,
          token: h(MARKET_WETH),
          identifierOrCriteria: 0n,
          startAmount: ETH / 2n,
          endAmount: ETH / 2n,
        },
      ],
      consideration,
      orderType: 2,
      startTime: 1_800_000_000n,
      endTime: 1_800_604_800n,
      zoneHash: h(MARKET_ZERO_HASH),
      salt: 11n,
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
    value: 0n,
  };
}

const leaf = (tokenId: bigint): Hex => keccak256(toHex(tokenId, { size: 32 }));
const pair = (a: Hex, b: Hex): Hex =>
  keccak256(concat(BigInt(a) <= BigInt(b) ? [a, b] : [b, a]));

/** A collection offer from another wallet for 6529 Gradient #42 or #43 (criteria root). */
function collectionOffer(root: bigint): Fill {
  const fill = gradientOffer();
  fill.parameters.consideration[0] = {
    ...fill.parameters.consideration[0]!,
    itemType: 4,
    identifierOrCriteria: root,
  };
  fill.resolvers = [
    { orderIndex: 0n, side: 1, index: 0n, identifier: 42n, criteriaProof: [] },
  ];
  return fill;
}

function acceptCases(): Case[] {
  const c = (name: string, base: () => Fill, edit?: Edit) => ({
    name,
    tx: build(base, edit),
  });
  const root = BigInt(pair(leaf(42n), leaf(43n)));
  const withProof = () => {
    const fill = collectionOffer(root);
    fill.resolvers[0]!.criteriaProof = [leaf(43n)];
    return fill;
  };
  return [
    c("accept-gradient-offer", gradientOffer),
    c("accept-memes-partial", gradientOffer, (f) => {
      f.parameters.orderType = 3;
      f.parameters.consideration[0] = {
        ...f.parameters.consideration[0]!,
        itemType: 3,
        token: h(MEMES),
        identifierOrCriteria: 7n,
        startAmount: 5n,
        endAmount: 5n,
      };
      f.numerator = 2n;
      f.denominator = 5n;
    }),
    c("accept-collection-offer-any-token", () => collectionOffer(0n)),
    c("accept-collection-offer-with-proof", withProof),
    c("accept-offer-without-fees", gradientOffer, (f) => {
      f.parameters.consideration = [f.parameters.consideration[0]!];
      f.parameters.totalOriginalConsiderationItems = 1n;
    }),
    // Refused by the market rules.
    c("accept-with-value", gradientOffer, (f) => {
      f.value = 1n;
    }),
    c("accept-weth-to-another-wallet", gradientOffer, (f) => {
      f.recipient = h(FRIEND);
    }),
    c("accept-own-offer", gradientOffer, (f) => {
      f.parameters.offerer = h(MARKET_VECTOR_FROM);
      f.parameters.consideration[0]!.recipient = h(MARKET_VECTOR_FROM);
    }),
    c("accept-fees-over-bound", gradientOffer, (f) => {
      fee(f, 2).startAmount = ETH / 10n;
      fee(f, 2).endAmount = ETH / 10n;
    }),
    c("accept-fee-in-eth", gradientOffer, (f) => {
      f.parameters.consideration[2] = pay(fee(f, 2).startAmount, CREATOR);
    }),
    c("accept-fee-to-seller", gradientOffer, (f) => {
      fee(f, 2).recipient = h(MARKET_VECTOR_FROM);
    }),
    c("accept-nft-to-another-wallet", gradientOffer, (f) => {
      f.parameters.consideration[0]!.recipient = h(FRIEND);
    }),
    c(
      "accept-collection-offer-without-resolver",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers = [];
      }
    ),
    c("accept-collection-offer-bad-proof", withProof, (f) => {
      f.resolvers[0]!.criteriaProof = [leaf(44n)];
    }),
    c("accept-collection-offer-wrong-token", withProof, (f) => {
      f.resolvers[0]!.identifier = 44n;
    }),
    c(
      "accept-any-token-with-proof",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers[0]!.criteriaProof = [leaf(43n)];
      }
    ),
    c("accept-resolver-for-exact-token", gradientOffer, (f) => {
      f.resolvers = [
        {
          orderIndex: 0n,
          side: 1,
          index: 0n,
          identifier: 42n,
          criteriaProof: [],
        },
      ];
    }),
    c(
      "accept-resolver-wrong-side",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers[0]!.side = 0;
      }
    ),
    c(
      "accept-resolver-other-order",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers[0]!.orderIndex = 1n;
      }
    ),
    c(
      "accept-resolver-other-item",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers[0]!.index = 1n;
      }
    ),
    c(
      "accept-two-resolvers",
      () => collectionOffer(0n),
      (f) => {
        f.resolvers = [f.resolvers[0]!, { ...f.resolvers[0]! }];
      }
    ),
    c("accept-proof-too-long", () => {
      // A root the 33-entry proof does lead to: only the length refuses it.
      const proof = Array.from({ length: 33 }, (_item, index) =>
        leaf(1000n + BigInt(index))
      );
      const root = proof.reduce(
        (hash, sibling) => pair(hash, sibling),
        leaf(42n)
      );
      const fill = collectionOffer(BigInt(root));
      fill.resolvers[0]!.criteriaProof = proof;
      return fill;
    }),
    c("accept-restricted-without-zone-data", gradientOffer, (f) => {
      f.extraData = h("0x");
    }),
    c("accept-open-order-with-zone-data", gradientOffer, (f) => {
      f.parameters.orderType = 0;
      f.parameters.zone = h(MARKET_ZERO);
    }),
    c("accept-signature-66-bytes", gradientOffer, (f) => {
      f.signature = h(`${SIGNATURE}00`);
    }),
    c("accept-unknown-collection", gradientOffer, (f) => {
      f.parameters.consideration[0]!.token = h(OTHER_NFT);
    }),
    c("accept-fulfiller-conduit-zero", gradientOffer, (f) => {
      f.fulfillerConduitKey = h(MARKET_ZERO_HASH);
    }),
    c("accept-tip-added", gradientOffer, (f) => {
      f.parameters.consideration.push(pay(ETH / 100n, FRIEND, "WETH"));
    }),
    c("accept-partial-on-full-order", gradientOffer, (f) => {
      f.parameters.consideration[0] = {
        ...f.parameters.consideration[0]!,
        itemType: 3,
        token: h(MEMES),
        startAmount: 5n,
        endAmount: 5n,
      };
      f.numerator = 2n;
      f.denominator = 5n;
    }),
    c("accept-huge-offer", gradientOffer, (f) => {
      f.parameters.offer[0]!.startAmount = 2n ** 100n;
      f.parameters.offer[0]!.endAmount = 2n ** 100n;
    }),
    c("accept-offer-in-eth", gradientOffer, (f) => {
      f.parameters.offer[0]!.itemType = 0;
      f.parameters.offer[0]!.token = h(MARKET_ZERO);
    }),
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
      o.consideration[1]!.startAmount = 2n ** 100n;
      o.consideration[1]!.endAmount = 2n ** 100n;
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

/** A Seaport order message as the market signs it (checksummed nested addresses). */
interface SignedOrder {
  offerer: string;
  zone: string;
  offer: Record<string, unknown>[];
  consideration: Record<string, unknown>[];
  orderType: number | string;
  startTime: bigint;
  endTime: bigint;
  zoneHash: string;
  salt: bigint;
  conduitKey: string;
  counter: bigint;
}

const signedItem = (
  itemType: number,
  token: string,
  identifier: bigint,
  amount: bigint,
  recipient?: string
): Record<string, unknown> => ({
  itemType,
  token: getAddress(token),
  identifierOrCriteria: identifier,
  startAmount: amount,
  endAmount: amount,
  ...(recipient === undefined ? {} : { recipient: getAddress(recipient) }),
});

/** The signer's listing of 6529 Gradient #42 for 1 ETH (1 % and 7 % fees). */
function listingOrder(): SignedOrder {
  return {
    offerer: getAddress(MARKET_VECTOR_FROM),
    zone: getAddress(MARKET_ZONE),
    offer: [signedItem(2, GRADIENT, 42n, 1n)],
    consideration: [
      signedItem(0, MARKET_ZERO, 0n, (ETH * 92n) / 100n, MARKET_VECTOR_FROM),
      signedItem(0, MARKET_ZERO, 0n, ETH / 100n, MARKETPLACE_FEE),
      signedItem(0, MARKET_ZERO, 0n, (ETH * 7n) / 100n, CREATOR),
    ],
    orderType: 2,
    startTime: 1_800_000_000n,
    endTime: 1_800_604_800n,
    zoneHash: MARKET_ZERO_HASH,
    salt: 99n,
    conduitKey: MARKET_CONDUIT_KEY,
    counter: 0n,
  };
}

/** The signer's offer of 0.5 WETH for The Memes #7 (0.5 % and 6.9 % fees). */
function offerOrder(): SignedOrder {
  return {
    ...listingOrder(),
    offer: [signedItem(1, MARKET_WETH, 0n, ETH / 2n)],
    consideration: [
      signedItem(3, MEMES, 7n, 1n, MARKET_VECTOR_FROM),
      signedItem(1, MARKET_WETH, 0n, 2_500_000_000_000_000n, MARKETPLACE_FEE),
      signedItem(1, MARKET_WETH, 0n, 34_500_000_000_000_000n, CREATOR),
    ],
  };
}

interface OrderCase {
  readonly name: string;
  readonly chainId?: number;
  readonly typedData: string;
  /** 6529 Desktop's own refusal when it differs: it refuses typed data it cannot hash first. */
  readonly hostProblem?: string;
  /** viem's EIP-712 digest, for orders viem can hash as built. */
  readonly digest?: Hex;
}

/** viem's digest of a market order as built (the wallet signs this). */
function orderDigest(message: SignedOrder): Hex | undefined {
  try {
    return hashTypedData({
      domain: MARKET_ORDER_DOMAIN,
      types: MARKET_ORDER_TYPES,
      primaryType: "OrderComponents",
      message,
    } as unknown as Parameters<typeof hashTypedData>[0]);
  } catch {
    return undefined;
  }
}

function orderJson(
  message: SignedOrder,
  options: {
    readonly domain?: Record<string, unknown>;
    readonly types?: Record<string, readonly { name: string; type: string }[]>;
    readonly primaryType?: string;
  } = {}
): string {
  const domain = options.domain ?? MARKET_ORDER_DOMAIN;
  return serializeTypedData({
    domain,
    types: {
      EIP712Domain: getTypesForEIP712Domain({ domain }),
      ...(options.types ?? MARKET_ORDER_TYPES),
    },
    primaryType: options.primaryType ?? "OrderComponents",
    message,
  } as unknown as Parameters<typeof serializeTypedData>[0]);
}

const item = (
  order: SignedOrder,
  list: "offer" | "consideration",
  index: number
) => order[list][index]!;

function orderCases(): OrderCase[] {
  const c = (
    name: string,
    base: () => SignedOrder,
    edit?: (order: SignedOrder) => void
  ): OrderCase => {
    const order = base();
    edit?.(order);
    const digest = orderDigest(order);
    return {
      name,
      typedData: orderJson(order),
      ...(digest === undefined ? {} : { digest }),
    };
  };
  const fees = (order: SignedOrder, amounts: readonly bigint[]) => {
    order.consideration = [
      order.consideration[0]!,
      ...amounts.map((amount, index) =>
        signedItem(
          0,
          MARKET_ZERO,
          0n,
          amount,
          index === 0 ? MARKETPLACE_FEE : CREATOR
        )
      ),
    ];
  };
  return [
    c("list-gradient", listingOrder),
    c("list-memes-partial", listingOrder, (o) => {
      o.orderType = 3;
      o.offer = [signedItem(3, MEMES, 7n, 5n)];
    }),
    c("list-in-weth", listingOrder, (o) => {
      o.consideration = o.consideration.map((entry) => ({
        ...entry,
        itemType: 1,
        token: getAddress(MARKET_WETH),
      }));
    }),
    c("list-no-fees", listingOrder, (o) => {
      o.consideration = [o.consideration[0]!];
    }),
    c("list-open-order", listingOrder, (o) => {
      o.orderType = 0;
      o.zone = getAddress(MARKET_ZERO);
    }),
    c("list-fees-at-bound", listingOrder, (o) => {
      item(o, "consideration", 0)["startAmount"] = (ETH * 85n) / 100n;
      item(o, "consideration", 0)["endAmount"] = (ETH * 85n) / 100n;
      fees(o, [ETH / 100n, (ETH * 14n) / 100n]);
    }),
    c("list-thirty-days", listingOrder, (o) => {
      o.endTime = o.startTime + 2_592_000n;
    }),
    c("list-item-type-as-text", listingOrder, (o) => {
      o.orderType = "2";
    }),
    c("list-starts-at-the-skew", listingOrder, (o) => {
      o.startTime = BigInt(MARKET_VECTOR_NOW) + 600n;
      o.endTime = o.startTime + 86_400n;
    }),
    c("offer-memes", offerOrder),
    c("offer-at-spend-cap", offerOrder, (o) => {
      o.offer = [signedItem(1, MARKET_WETH, 0n, 10n * ETH)];
    }),
    // Refused by the market rules.
    c("list-for-another-wallet", listingOrder, (o) => {
      o.offerer = getAddress(SELLER);
    }),
    c("list-conduit-zero", listingOrder, (o) => {
      o.conduitKey = MARKET_ZERO_HASH;
    }),
    c("list-restricted-without-zone", listingOrder, (o) => {
      o.zone = getAddress(MARKET_ZERO);
    }),
    c("list-zone-hash", listingOrder, (o) => {
      o.zoneHash = `0x${"01".repeat(32)}`;
    }),
    c("list-order-type-4", listingOrder, (o) => {
      o.orderType = 4;
    }),
    c("list-auction", listingOrder, (o) => {
      item(o, "consideration", 0)["endAmount"] = ETH / 2n;
    }),
    c("list-seller-not-first", listingOrder, (o) => {
      o.consideration = [
        o.consideration[1]!,
        o.consideration[0]!,
        o.consideration[2]!,
      ];
    }),
    c("list-fees-over-bound", listingOrder, (o) => {
      item(o, "consideration", 0)["startAmount"] = (ETH * 85n) / 100n - 1n;
      item(o, "consideration", 0)["endAmount"] = (ETH * 85n) / 100n - 1n;
      fees(o, [ETH / 100n, (ETH * 14n) / 100n + 1n]);
    }),
    c("list-fee-to-signer", listingOrder, (o) => {
      item(o, "consideration", 2)["recipient"] = getAddress(MARKET_VECTOR_FROM);
    }),
    c("list-fee-to-zero", listingOrder, (o) => {
      item(o, "consideration", 2)["recipient"] = getAddress(MARKET_ZERO);
    }),
    c("list-zero-fee", listingOrder, (o) => {
      item(o, "consideration", 2)["startAmount"] = 0n;
      item(o, "consideration", 2)["endAmount"] = 0n;
    }),
    c("list-mixed-currencies", listingOrder, (o) => {
      o.consideration[2] = {
        ...item(o, "consideration", 2),
        itemType: 1,
        token: getAddress(MARKET_WETH),
      };
    }),
    c("list-too-long", listingOrder, (o) => {
      o.endTime = o.startTime + 2_592_001n;
    }),
    c("list-ended-before-start", listingOrder, (o) => {
      o.endTime = o.startTime;
    }),
    c("list-starts-later", listingOrder, (o) => {
      o.startTime = BigInt(MARKET_VECTOR_NOW) + 601n;
      o.endTime = o.startTime + 86_400n;
    }),
    c("list-starts-in-two-years", listingOrder, (o) => {
      o.startTime = BigInt(MARKET_VECTOR_NOW) + 63_072_000n;
      o.endTime = o.startTime + 2_592_000n;
    }),
    c("list-ends-after-thirty-days", listingOrder, (o) => {
      o.startTime = BigInt(MARKET_VECTOR_NOW) - 10n;
      o.endTime = BigInt(MARKET_VECTOR_NOW) + 2_592_601n;
    }),
    c("offer-starts-later", offerOrder, (o) => {
      o.startTime = BigInt(MARKET_VECTOR_NOW) + 601n;
      o.endTime = o.startTime + 86_400n;
    }),
    c("offer-item-with-identifier", offerOrder, (o) => {
      o.offer = [signedItem(1, MARKET_WETH, 1n, ETH / 2n)];
    }),
    c("offer-of-nothing", offerOrder, (o) => {
      o.offer = [signedItem(1, MARKET_WETH, 0n, 0n)];
    }),
    c("order-uint-as-hex", listingOrder, (o) => {
      item(o, "offer", 0)["startAmount"] = "0x1";
      item(o, "offer", 0)["endAmount"] = "0x1";
    }),
    c("order-uint-with-leading-zero", listingOrder, (o) => {
      o.salt = "099" as unknown as bigint;
    }),
    c("list-far-future", listingOrder, (o) => {
      o.startTime = 2n ** 64n - 10n;
      o.endTime = 2n ** 64n;
    }),
    c("list-unknown-collection", listingOrder, (o) => {
      o.offer = [signedItem(2, OTHER_NFT, 42n, 1n)];
    }),
    c("list-criteria", listingOrder, (o) => {
      o.offer = [signedItem(4, GRADIENT, 0n, 1n)];
    }),
    c("list-erc721-two-copies", listingOrder, (o) => {
      o.offer = [signedItem(2, GRADIENT, 42n, 2n)];
    }),
    c("list-two-offer-items", listingOrder, (o) => {
      o.offer = [
        signedItem(2, GRADIENT, 42n, 1n),
        signedItem(2, GRADIENT, 43n, 1n),
      ];
    }),
    c("list-seventeen-items", listingOrder, (o) => {
      fees(
        o,
        Array.from({ length: 16 }, () => ETH / 1000n)
      );
    }),
    c("list-huge-price", listingOrder, (o) => {
      item(o, "consideration", 0)["startAmount"] = 2n ** 100n;
      item(o, "consideration", 0)["endAmount"] = 2n ** 100n;
    }),
    c("offer-over-spend-cap", offerOrder, (o) => {
      o.offer = [signedItem(1, MARKET_WETH, 0n, 10n * ETH + 1n)];
    }),
    c("offer-in-eth", offerOrder, (o) => {
      o.offer = [signedItem(0, MARKET_ZERO, 0n, ETH / 2n)];
    }),
    c("offer-for-collection", offerOrder, (o) => {
      o.consideration[0] = signedItem(5, MEMES, 0n, 1n, MARKET_VECTOR_FROM);
    }),
    c("offer-delivered-elsewhere", offerOrder, (o) => {
      item(o, "consideration", 0)["recipient"] = getAddress(FRIEND);
    }),
    c("offer-fee-in-eth", offerOrder, (o) => {
      o.consideration[2] = {
        ...item(o, "consideration", 2),
        itemType: 0,
        token: getAddress(MARKET_ZERO),
      };
    }),
    c("offer-fees-over-bound", offerOrder, (o) => {
      item(o, "consideration", 2)["startAmount"] = ETH / 5n;
      item(o, "consideration", 2)["endAmount"] = ETH / 5n;
    }),
    {
      name: "order-uint-above-2-53",
      typedData: orderJson({
        ...listingOrder(),
        salt: (2 ** 53) as unknown as bigint,
      }),
      hostProblem: "unhashable-typed-data",
    },
    // Not an order the table lists.
    {
      name: "order-bulk",
      typedData: orderJson(
        { tree: [listingOrder(), listingOrder()] } as unknown as SignedOrder,
        {
          types: {
            BulkOrder: [{ name: "tree", type: "OrderComponents[2]" }],
            ...MARKET_ORDER_TYPES,
          },
          primaryType: "BulkOrder",
        }
      ),
    },
    {
      name: "order-other-version",
      typedData: orderJson(listingOrder(), {
        domain: { ...MARKET_ORDER_DOMAIN, version: "1.5" },
      }),
    },
    {
      name: "order-other-contract",
      typedData: orderJson(listingOrder(), {
        domain: { ...MARKET_ORDER_DOMAIN, verifyingContract: SELLER },
      }),
    },
    {
      name: "order-other-chain",
      chainId: SEPOLIA,
      typedData: orderJson(listingOrder(), {
        domain: { ...MARKET_ORDER_DOMAIN, chainId: SEPOLIA },
      }),
    },
    {
      name: "order-extra-field",
      typedData: orderJson(
        { ...listingOrder(), note: "hello" } as SignedOrder,
        {
          types: {
            ...MARKET_ORDER_TYPES,
            OrderComponents: [
              ...MARKET_ORDER_TYPES.OrderComponents,
              { name: "note", type: "string" },
            ],
          },
        }
      ),
    },
  ];
}

const MEME_LAB = "0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb";
const NEXTGEN = "0x45882f9bc325e14fbb298a1df930c43a874b83ae";
const APPROVALS = parseAbi([
  "function approve(address spender, uint256 amount)",
  "function setApprovalForAll(address operator, bool approved)",
  "function increaseAllowance(address spender, uint256 amount)",
]);

function approvalCases(): Case[] {
  const tx = (
    name: string,
    to: string,
    data: Hex,
    value = 0n,
    chainId?: number
  ): Case => ({
    name,
    tx: { from: MARKET_VECTOR_FROM, to, data, value: numberToHex(value) },
    ...(chainId === undefined ? {} : { chainId }),
  });
  const approve = (spender: string, amount: bigint) =>
    encodeFunctionData({
      abi: APPROVALS,
      functionName: "approve",
      args: [h(spender), amount],
    });
  const approveAll = (operator: string, approved: boolean) =>
    encodeFunctionData({
      abi: APPROVALS,
      functionName: "setApprovalForAll",
      args: [h(operator), approved],
    });
  const MAX = 2n ** 256n - 1n;
  return [
    tx("approve-weth", MARKET_WETH, approve(MARKET_CONDUIT, ETH / 2n)),
    tx("approve-weth-at-cap", MARKET_WETH, approve(MARKET_CONDUIT, 10n * ETH)),
    tx("approve-gradient-token", GRADIENT, approve(MARKET_CONDUIT, 42n)),
    tx(
      "approve-nextgen-token",
      NEXTGEN,
      approve(MARKET_CONDUIT, 10_000_000_042n)
    ),
    tx("approve-memes-collection", MEMES, approveAll(MARKET_CONDUIT, true)),
    tx(
      "approve-meme-lab-collection",
      MEME_LAB,
      approveAll(MARKET_CONDUIT, true)
    ),
    // Refused by the market rules.
    tx("approve-weth-unlimited", MARKET_WETH, approve(MARKET_CONDUIT, MAX)),
    tx(
      "approve-weth-over-cap",
      MARKET_WETH,
      approve(MARKET_CONDUIT, 10n * ETH + 1n)
    ),
    tx("approve-weth-zero", MARKET_WETH, approve(MARKET_CONDUIT, 0n)),
    tx(
      "approve-weth-with-value",
      MARKET_WETH,
      approve(MARKET_CONDUIT, ETH),
      1n
    ),
    tx("approve-memes-revoke", MEMES, approveAll(MARKET_CONDUIT, false)),
    tx(
      "approve-gradient-collection",
      GRADIENT,
      approveAll(MARKET_CONDUIT, true)
    ),
    tx("approve-memes-token", MEMES, approve(MARKET_CONDUIT, 7n)),
    tx("approve-weth-for-all", MARKET_WETH, approveAll(MARKET_CONDUIT, true)),
    {
      name: "approve-not-strict",
      tx: {
        from: MARKET_VECTOR_FROM,
        to: MARKET_WETH,
        data: h(`${approve(MARKET_CONDUIT, ETH)}00`),
        value: "0x0",
      },
    },
    // Not the market's: left to the transaction allow-list, which refuses them.
    tx("approve-weth-other-spender", MARKET_WETH, approve(SELLER, ETH)),
    tx("approve-memes-other-operator", MEMES, approveAll(SELLER, true)),
    tx("approve-seaport-directly", GRADIENT, approve(MARKET_SEAPORT, 42n)),
    tx("approve-other-nft", OTHER_NFT, approve(MARKET_CONDUIT, 42n)),
    tx(
      "increase-weth-allowance",
      MARKET_WETH,
      encodeFunctionData({
        abi: APPROVALS,
        functionName: "increaseAllowance",
        args: [h(MARKET_CONDUIT), ETH],
      })
    ),
    tx(
      "approve-weth-on-sepolia",
      MARKET_WETH,
      approve(MARKET_CONDUIT, ETH),
      0n,
      SEPOLIA
    ),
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
    tx("seaport-validate", `0x88147732${"00".repeat(32)}`),
    tx("seaport-match-orders", `0xa8174404${"00".repeat(32)}`),
    // Batch buys are not on the table yet; listing them changes this verdict.
    tx("seaport-match-advanced-orders", `0xf2d12b12${"00".repeat(32)}`),
    tx("seaport-fulfill-order", `0xb3a34c4c${"00".repeat(32)}`),
    tx("seaport-fulfill-basic-order", `0xfb0f3ee1${"00".repeat(32)}`),
    tx("seaport-fulfill-basic-order-efficient", `0x00000000${"00".repeat(32)}`),
    tx("seaport-fulfill-available-orders", `0xed98a574${"00".repeat(32)}`),
    tx(
      "seaport-fulfill-available-advanced-orders",
      `0x87201b41${"00".repeat(32)}`
    ),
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
  if (trade.action === "approve")
    return {
      ok: true,
      action: trade.action,
      kind: trade.kind,
      contract: trade.contract,
      amountWei: text(trade.amountWei),
      tokenId: text(trade.tokenId),
    };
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
  if (trade.action === "accept")
    return {
      ...common,
      sellerWei: text(trade.sellerWei),
      fees: trade.fees.map((item) => ({
        recipient: item.recipient,
        amountWei: text(item.amountWei),
      })),
      buyer: trade.buyer,
      orderType: trade.orderType,
      criteria: trade.criteria,
    };
  if (trade.action === "list" || trade.action === "offer")
    return {
      ...common,
      sellerWei: text(trade.sellerWei),
      fees: trade.fees.map((fee) => ({
        recipient: fee.recipient,
        amountWei: text(fee.amountWei),
      })),
      orderType: trade.orderType,
      startTime: text(trade.startTime),
      endTime: text(trade.endTime),
    };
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
  const transactions = [
    ...cases(),
    ...cancelCases(),
    ...approvalCases(),
    ...acceptCases(),
    ...rawCases(),
  ].map(({ name, tx, chainId = 1 }) => {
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
  });
  const orders = orderCases().map(
    ({ name, typedData, digest, hostProblem, chainId = 1 }) => {
      const parsed = parseWalletRequest(
        {
          method: "eth_signTypedData_v4",
          params: [MARKET_VECTOR_FROM, typedData],
          address: MARKET_VECTOR_FROM,
          chainId,
        },
        [1, SEPOLIA]
      );
      if (!parsed.ok) throw new Error(`vector ${name} does not parse`);
      const described = describeWalletRequest(
        parsed.value,
        "http://localhost:6529",
        MARKET_VECTOR_NOW * 1000
      );
      let result: Record<string, unknown>;
      if (!described.ok) result = { ok: false, problem: described.refusal };
      else if (described.value.kind === "market")
        result = verdict(described.value.trade);
      else throw new Error(`vector ${name} is not a trade`);
      return {
        name,
        chainId,
        typedData,
        ...(result["ok"] === true && digest !== undefined ? { digest } : {}),
        ...(hostProblem === undefined ? {} : { hostProblem }),
        verdict: result,
      };
    }
  );
  return { transactions, orders };
}
