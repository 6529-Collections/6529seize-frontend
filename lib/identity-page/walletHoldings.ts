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

function isCompletePage(page: HoldingsPage): page is HoldingsPage & {
  readonly holdings: readonly HoldingRow[];
  readonly more: boolean;
} {
  return Array.isArray(page.holdings) && typeof page.more === "boolean";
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
    if (answer === null) {
      return { rows, partial: false };
    }
    if (!isCompletePage(answer)) {
      throw new Error("The wallet's NFT holdings page is incomplete.");
    }
    rows.push(...answer.holdings);
    if (!answer.more) {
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

/** One class of a work that a wallet holds units of, checked. */
export interface WalletHoldingRow {
  readonly workId: Hex;
  /** 1 to 255. */
  readonly classIndex: number;
  /** Each unit has its own number. */
  readonly numbered: boolean;
  readonly quantity: bigint;
  /** Units in a listing, which can't move or burn. */
  readonly locked: bigint;
  /** Units held back as granted, which can't move or burn either. */
  readonly granted: bigint;
  /**
   * The version its alike units show. Null on a numbered row, whose units
   * each show their own, and where the 6529 chain gives none (before its
   * rule version 18).
   */
  readonly contentVersion: number | null;
}

const WORD = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const U64_MAX = (1n << 64n) - 1n;

/** A count the gateway writes as a decimal string, within 64 bits. */
function u64Of(value: unknown): bigint | null {
  if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) {
    return null;
  }
  const count = BigInt(value);
  return count <= U64_MAX ? count : null;
}

/** A row's content version: null when it gives none, undefined when it doesn't fit. */
function versionOf(value: unknown): number | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1
    ? value
    : undefined;
}

/**
 * One row of /v1/holdings/by-wallet, checked: null when any field is
 * missing or doesn't fit.
 */
function holdingRowOf(value: unknown): WalletHoldingRow | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const row = value as Readonly<Record<string, unknown>>;
  const { workId, classIndex, numbered } = row;
  const quantity = u64Of(row["quantity"]);
  const locked = u64Of(row["locked"]);
  const granted = u64Of(row["granted"]);
  const contentVersion = versionOf(row["contentVersion"]);
  if (
    typeof workId !== "string" ||
    !WORD.test(workId) ||
    typeof classIndex !== "number" ||
    !Number.isInteger(classIndex) ||
    classIndex < 1 ||
    classIndex > 255 ||
    typeof numbered !== "boolean" ||
    quantity === null ||
    locked === null ||
    granted === null ||
    contentVersion === undefined ||
    (numbered && contentVersion !== null)
  ) {
    return null;
  }
  return {
    workId: lower(workId) as Hex,
    classIndex,
    numbered,
    quantity,
    locked,
    granted,
    contentVersion,
  };
}

/**
 * Every class of a work that `wallet` holds units of, checked, read page by
 * page as readWalletHoldings reads them, and partial at the same cap.
 * "unknown" when the read fails or any row doesn't fit, so a screen never
 * acts on a misread part of a wallet's NFTs.
 */
export async function readHoldingRows(
  wallet: string,
  signal?: AbortSignal
): Promise<
  | {
      readonly rows: readonly WalletHoldingRow[];
      readonly partial: boolean;
    }
  | "unknown"
> {
  if (!ADDRESS.test(wallet)) {
    return "unknown";
  }
  try {
    const read = await readAllHoldings(lower(wallet) as Hex, signal);
    const rows = read.rows.map(holdingRowOf);
    return rows.includes(null)
      ? "unknown"
      : { rows: rows as WalletHoldingRow[], partial: read.partial };
  } catch {
    return "unknown";
  }
}
