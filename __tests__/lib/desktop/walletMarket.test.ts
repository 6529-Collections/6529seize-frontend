import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  buildMarketVectors,
  MARKET_VECTOR_FROM,
  MARKET_VECTOR_NOW,
} from "@/__tests__/fixtures/desktop-wallet-market/vectors";
import {
  MARKET_ABI,
  MARKET_CONDUIT,
  MARKET_CONDUIT_KEY,
  MARKET_SEAPORT,
  MARKET_ZONE,
} from "@/components/collect/market-validation";
import { parseWalletRequest } from "@/lib/desktop/wallet-forwarding";
import { walletBridgeMarketActions } from "@/lib/desktop/wallet-market/capability";
import {
  canonicalMarketJson,
  MARKET_FUNCTIONS,
  walletMarketHash,
} from "@/lib/desktop/wallet-market/table";
import { describeWalletRequest } from "@/lib/desktop/walletRequestDescribe";
import { toFunctionSelector } from "viem";

const FIXTURES = path.join(__dirname, "../../fixtures/desktop-wallet-market");
const TABLE_FIXTURE = path.join(FIXTURES, "website-market.json");
const VECTORS_FIXTURE = path.join(FIXTURES, "website-market-vectors.json");
/** Set to rewrite the JSON fixtures from the sources (then review the diff). */
const UPDATE = process.env["UPDATE_DESKTOP_TX_FIXTURES"] === "1";

function readFixture(file: string, expected: unknown): unknown {
  if (UPDATE) writeFileSync(file, `${JSON.stringify(expected, null, 2)}\n`);
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

const ORIGIN = "http://localhost:6529";

describe("6529 Desktop market table", () => {
  it("is the fixture 6529 Desktop compares with, hash included", () => {
    const table = {
      sha256: walletMarketHash(),
      canonical: JSON.parse(canonicalMarketJson()) as unknown,
    };
    expect(readFixture(TABLE_FIXTURE, table)).toEqual(table);
    expect(walletMarketHash()).toMatch(/^[0-9a-f]{64}$/);
  });

  it("pins the Collect market's own contracts and Seaport's fulfil call", () => {
    const canonical = JSON.parse(canonicalMarketJson()) as Record<
      string,
      unknown
    >;
    expect(canonical["seaport"]).toBe(MARKET_SEAPORT);
    expect(canonical["conduit"]).toBe(MARKET_CONDUIT);
    expect(canonical["conduitKey"]).toBe(MARKET_CONDUIT_KEY);
    expect(canonical["zone"]).toBe(MARKET_ZONE);
    const fulfil = MARKET_ABI.find(
      (item) => item.type === "function" && item.name === "fulfillAdvancedOrder"
    );
    expect(fulfil).toBeDefined();
    expect(toFunctionSelector(MARKET_FUNCTIONS.buy)).toBe(
      toFunctionSelector(fulfil!)
    );
  });

  it("forwards trades only to a shell with the same table", () => {
    const base = {
      version: 1,
      methods: ["personal_sign", "eth_signTypedData_v4", "eth_sendTransaction"],
    };
    expect(
      walletBridgeMarketActions({ ...base, marketOrders: walletMarketHash() })
    ).toEqual(["buy", "cancel", "list", "offer", "approve", "accept"]);
    expect(
      walletBridgeMarketActions({ ...base, marketOrders: "0".repeat(64) })
    ).toEqual([]);
    expect(walletBridgeMarketActions(base)).toEqual([]);
    expect(
      walletBridgeMarketActions({
        ...base,
        methods: ["personal_sign"],
        marketOrders: walletMarketHash(),
      })
    ).toEqual([]);
  });
});

describe("6529 Desktop market vectors", () => {
  const { transactions, orders } = buildMarketVectors();

  it("are the fixture 6529 Desktop checks its own rules against", () => {
    const dump = {
      from: MARKET_VECTOR_FROM,
      now: MARKET_VECTOR_NOW,
      transactions,
      orders,
    };
    expect(readFixture(VECTORS_FIXTURE, dump)).toEqual(dump);
  });

  it("accept the listed trades and refuse everything else", () => {
    const accepted = [...transactions, ...orders]
      .filter((vector) => vector.verdict["ok"] === true)
      .map((vector) => vector.name);
    expect(accepted).toEqual([
      "buy-gradient-eth",
      "buy-memes-partial",
      "buy-memes-whole-listing",
      "buy-weth-listing",
      "buy-for-another-wallet",
      "buy-bulk-signature",
      "buy-at-spend-cap",
      "buy-seller-conduit-zero",
      "cancel-listing",
      "cancel-weth-listing",
      "cancel-offer",
      "approve-weth",
      "approve-weth-at-cap",
      "approve-gradient-token",
      "approve-nextgen-token",
      "approve-memes-collection",
      "approve-meme-lab-collection",
      "accept-gradient-offer",
      "accept-memes-partial",
      "accept-collection-offer-any-token",
      "accept-collection-offer-with-proof",
      "accept-offer-without-fees",
      "list-gradient",
      "list-memes-partial",
      "list-in-weth",
      "list-no-fees",
      "list-open-order",
      "list-fees-at-bound",
      "list-thirty-days",
      "list-item-type-as-text",
      "list-starts-at-the-skew",
      "offer-memes",
      "offer-at-spend-cap",
    ]);
    const names = [...transactions, ...orders].map((vector) => vector.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(transactions.map((vector) => [vector.name, vector] as const))(
    "%s: the browser page gives the same verdict",
    (_name, vector) => {
      const parsed = parseWalletRequest(
        {
          method: "eth_sendTransaction",
          params: [vector.tx],
          address: MARKET_VECTOR_FROM,
          chainId: vector.chainId,
        },
        [1, 11_155_111]
      );
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const described = describeWalletRequest(parsed.value, ORIGIN);
      if (vector.verdict.ok) {
        expect(described.ok).toBe(true);
        if (described.ok) expect(described.value.kind).toBe("market");
      } else {
        expect(described).toEqual({
          ok: false,
          refusal: vector.verdict.problem,
        });
      }
    }
  );

  it("give accepted orders the digest viem signs", () => {
    const signed = orders.filter((vector) => vector.verdict["ok"] === true);
    expect(signed.every((vector) => "digest" in vector)).toBe(true);
  });
});
