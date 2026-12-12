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
  /**
   * True when the holdings read stopped at its page cap with more to read.
   * Pieces and works then count only the rows read: the wallet holds at
   * least that many.
   */
  readonly partial: boolean;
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
/**
 * Pages read at most. The gateway finds a wallet's rows by reading the
 * chain's holding records in order of work, then holder, and skipping other
 * wallets' rows. A page ends at HOLDINGS_PAGE of this wallet's rows or after
 * 10,000 records read, whichever comes first, so a page can hold no rows and
 * still say there are more. 20 pages cover 200,000 holding records on the
 * whole chain, or 20,000 of this wallet's rows, in at most 20 requests a
 * wallet. Past that the count is partial and says so.
 */
const HOLDINGS_PAGES = 20;

interface HoldingsPage {
  readonly holdings?: readonly HoldingRow[];
  readonly more?: unknown;
  readonly next?: unknown;
}

/**
 * A wallet's holdings rows, page by page. A page says whether there are
 * `more` and where the `next` one starts. At the cap the rows read so far
 * come back marked partial. Any other stop short of the end fails the
 * read, as the first page's failure does: a later page that fails or is
 * missing, or a page that says there are more without moving on.
 */
async function readAllHoldings(
  address: Hex,
  signal?: AbortSignal
): Promise<{
  readonly rows: readonly HoldingRow[];
  readonly partial: boolean;
}> {
  const rows: HoldingRow[] = [];
  let after: string | undefined;
  for (let page = 0; page < HOLDINGS_PAGES; page += 1) {
    // Only the first page may be missing: the chain holds nothing for the
    // wallet.
    const answer = await chainGatewayGet<HoldingsPage | null>(
      `/v1/holdings/by-wallet/${address}`,
      {
        signal,
        query: { ...HEAD, limit: HOLDINGS_PAGE, after },
        nullOn404: page === 0,
      }
    );
    if (answer === null && page > 0) {
      throw new Error(
        "The 6529 Network gave no answer for a later page of this wallet's NFTs."
      );
    }
    rows.push(...(answer?.holdings ?? []));
    if (answer?.more !== true) {
      return { rows, partial: false };
    }
    const next = asText(answer.next);
    if (next === null || next === after) {
      throw new Error(
        "The 6529 Network said this wallet holds more NFTs but gave no next page."
      );
    }
    after = next;
  }
  return { rows, partial: true };
}

export async function readWalletHoldings(
  wallet: Hex,
  signal?: AbortSignal
): Promise<WalletHoldings> {
  const address = lower(wallet) as Hex;
  const [assets, pieces, held] = await Promise.all([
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
    pieces: pieces.rows.reduce(
      (sum, row) => sum + (asNumber(row.quantity) ?? 0),
      0
    ),
    works: new Set(pieces.rows.map((row) => asText(row.workId))).size,
    partial: pieces.partial,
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
