import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { asNumber, asText, HEAD, lower, unitsToDecimal } from "./chainValues";

/** What one wallet holds on the 6529 chain. */
export interface WalletHoldings {
  readonly wallet: Hex;
  /** $fake6529, in whole units with up to 18 decimals, as a decimal string. */
  readonly balance: string;
  /** Other assets made on the chain: their symbol and amount. */
  readonly assets: readonly {
    readonly symbol: string;
    readonly amount: string;
  }[];
  /** 6529 NFT pieces held, and how many works they are of. */
  readonly pieces: number;
  readonly works: number;
  /** $fake6529 sent to it that waits for it to claim. */
  readonly waiting: string;
}

interface AssetRow {
  readonly amount?: unknown;
  readonly kind?: unknown;
  readonly symbol?: unknown;
  readonly decimals?: unknown;
}

/** The currency's kind among a wallet's assets. */
const KIND_CURRENCY = 1;

interface HoldingRow {
  readonly workId?: unknown;
  readonly quantity?: unknown;
}

/** Rows asked for in one page of a wallet's holdings. */
const HOLDINGS_PAGE = 1000;
/** Pages read before giving up: 20,000 rows, far past any wallet today. */
const HOLDINGS_PAGES = 20;

/**
 * Every row of a wallet's holdings. A page says whether there are `more`
 * and where the `next` one starts. A count from part of the rows would be
 * wrong, so a list longer than the cap, or one that says there are more
 * without moving on, fails the read.
 */
async function readAllHoldings(
  address: Hex,
  signal?: AbortSignal
): Promise<readonly HoldingRow[]> {
  const rows: HoldingRow[] = [];
  let after: string | undefined;
  for (let page = 0; page < HOLDINGS_PAGES; page += 1) {
    const answer = await chainGatewayGet<{
      readonly holdings?: readonly HoldingRow[];
      readonly more?: unknown;
      readonly next?: unknown;
    } | null>(`/v1/holdings/by-wallet/${address}`, {
      signal,
      query: { ...HEAD, limit: HOLDINGS_PAGE, after },
      nullOn404: true,
    });
    rows.push(...(answer?.holdings ?? []));
    if (answer?.more !== true) {
      return rows;
    }
    const next = asText(answer.next);
    if (next === null || next === after) {
      throw new Error(
        "The 6529 Network said this wallet holds more NFTs but gave no next page."
      );
    }
    after = next;
  }
  throw new Error("This wallet holds more NFTs than this page reads.");
}

export async function readWalletHoldings(
  wallet: Hex,
  signal?: AbortSignal
): Promise<WalletHoldings> {
  const address = lower(wallet) as Hex;
  const [assets, pieceRows, held] = await Promise.all([
    chainGatewayGet<readonly AssetRow[] | null>(
      `/v1/assets/by-wallet/${address}`,
      { signal, query: { ...HEAD, limit: 100 }, nullOn404: true }
    ),
    readAllHoldings(address, signal),
    readHeld(address, signal),
  ]);
  const rows: readonly AssetRow[] = assets ?? [];
  const currency = rows.find((row) => asNumber(row.kind) === KIND_CURRENCY);
  const others = rows
    .filter((row) => row !== currency && asText(row.symbol) !== null)
    .map((row) => ({
      symbol: asText(row.symbol) ?? "",
      amount: unitsToDecimal(row.amount, asNumber(row.decimals) ?? 0),
    }));
  return {
    wallet: address,
    balance: unitsToDecimal(currency?.amount ?? "0", 18),
    assets: others,
    pieces: pieceRows.reduce(
      (sum, row) => sum + (asNumber(row.quantity) ?? 0),
      0
    ),
    works: new Set(pieceRows.map((row) => asText(row.workId))).size,
    waiting: held,
  };
}

/** The $fake6529 waiting for `wallet` to claim, as a decimal string. */
async function readHeld(wallet: Hex, signal?: AbortSignal): Promise<string> {
  const held = await chainGatewayGet<{
    readonly waitingForYou?: readonly { readonly amount?: unknown }[];
  } | null>(`/v1/held/${wallet}`, { signal, query: HEAD, nullOn404: true });
  const total = (held?.waitingForYou ?? []).reduce((sum, row) => {
    const amount = typeof row.amount === "string" ? row.amount : "";
    return /^\d+$/.test(amount) ? sum + BigInt(amount) : sum;
  }, 0n);
  return unitsToDecimal(total.toString(), 18);
}
