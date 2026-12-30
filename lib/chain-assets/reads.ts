import type { Hex } from "viem";

import { chainGatewayGet } from "@/lib/chain-identity/gateway";

import { isTokenDecimals } from "./units";

/**
 * The chain read the token burn screen uses, checked into a plain shape:
 * what a wallet holds (GET /v1/assets/by-wallet/{a}). Every figure comes
 * from the read; a token's decimal places are its own.
 */

const HEAD = { at: "head" } as const;

/** An Asset record's kinds (chain-tx `asset_ops.rs` `kind`). */
export const TOKEN_KIND = {
  CURRENCY: 1,
  /** Made by an identity with ASSET_CREATE: the only kind its screens act on. */
  CREATED: 2,
  BRIDGED: 3,
  SHARE: 4,
} as const;

/** The most rows one read of a wallet's tokens lists (chain-api MAX_ROWS). */
const HELD_PAGE = 1000;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const lower = (value: string): string => value.toLowerCase();
const isWord = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const isAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
const units = (value: unknown): bigint | null => {
  if (typeof value !== "string" || !/^\d{1,39}$/.test(value)) {
    return null;
  }
  const amount = BigInt(value);
  return amount < 1n << 128n ? amount : null;
};
const small = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

/** One row of a wallet's tokens: what it holds of one asset. */
interface HeldToken {
  readonly assetId: Hex;
  /** In the asset's base units. */
  readonly amount: bigint;
  /** Null where the chain has no Asset record for it. */
  readonly kind: number | null;
  readonly symbol: string | null;
  readonly decimals: number | null;
}

function heldTokenOf(row: unknown): HeldToken | null {
  if (!isRecord(row) || !isWord(row["assetId"])) {
    return null;
  }
  const amount = units(row["amount"]);
  const decimals = row["decimals"];
  if (amount === null) {
    return null;
  }
  return {
    assetId: lower(row["assetId"]) as Hex,
    amount,
    kind: small(row["kind"]),
    symbol: typeof row["symbol"] === "string" ? row["symbol"] : null,
    decimals: isTokenDecimals(decimals) ? decimals : null,
  };
}

/** What a wallet holds, as one read lists it. */
export interface HeldTokens {
  readonly rows: readonly HeldToken[];
  /** True when the read listed a full page, which leaves out any past it. */
  readonly partial: boolean;
}

/**
 * The by-wallet read's rows, checked; null when any row doesn't fit or
 * one token shows twice, since a wallet holds one amount of each.
 */
function heldTokensOf(data: unknown): HeldTokens | null {
  if (data === null) {
    return { rows: [], partial: false };
  }
  if (!Array.isArray(data)) {
    return null;
  }
  const rows = data.map(heldTokenOf);
  if (rows.includes(null)) {
    return null;
  }
  const held = rows as HeldToken[];
  if (new Set(held.map((row) => row.assetId)).size !== held.length) {
    return null;
  }
  return { rows: held, partial: held.length >= HELD_PAGE };
}

/**
 * What `wallet` holds, the first HELD_PAGE assets by ID; "unknown" when the
 * chain didn't answer or gave rows that don't fit.
 */
export async function readHeldTokens(
  wallet: string,
  signal?: AbortSignal
): Promise<HeldTokens | "unknown"> {
  if (!isAddress(wallet)) {
    return "unknown";
  }
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/assets/by-wallet/${lower(wallet)}`,
      { signal, query: { ...HEAD, limit: HELD_PAGE }, nullOn404: true }
    );
    return heldTokensOf(data) ?? "unknown";
  } catch {
    return "unknown";
  }
}
