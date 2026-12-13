import type { Hex } from "viem";

import { chainGatewayGet } from "@/lib/chain-identity/gateway";

import { isTokenDecimals } from "./units";

/**
 * The chain reads the token screens use, each checked into a plain shape:
 * one token (GET /v1/assets/{id}), what a wallet holds
 * (GET /v1/assets/by-wallet/{a}), and what making a token costs
 * (GET /v1/ops). Every figure comes from the read; a token's decimal
 * places are its own.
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

/** ASSET_CREATE's supply modes (chain-tx `asset_ops.rs` `supply`). */
export const SUPPLY_MODE = { FIXED: 1, CAPPED: 2 } as const;

/** The most rows one read of a wallet's tokens lists (chain-api MAX_ROWS). */
export const HELD_PAGE = 1000;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const lower = (value: string): string => value.toLowerCase();
const isWord = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
const isAddress = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
const units = (value: unknown): bigint | null =>
  typeof value === "string" && /^\d{1,39}$/.test(value) ? BigInt(value) : null;
const small = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
const wordOrNull = (value: unknown): Hex | null | undefined => {
  if (value === null || value === undefined) {
    return null;
  }
  return isWord(value) ? (lower(value) as Hex) : undefined;
};

/** One token, as the chain's asset read gives it. */
export interface TokenFacts {
  readonly assetId: Hex;
  readonly kind: number;
  readonly symbol: string;
  /** Its own decimal places, 0 to 18. */
  readonly decimals: number;
  readonly cap: bigint;
  readonly issued: bigint;
  readonly burned: bigint;
  /** The identity that issues more; null for a fixed supply. */
  readonly controller: Hex | null;
  /** The identity that made it; null for a token no identity made. */
  readonly creator: Hex | null;
  readonly createdMs: number | null;
  /** Made before the 6529 chain moved to $6529: it can only be burned. */
  readonly testAsset: boolean;
}

/** The asset read's data, checked; null for an answer that doesn't fit. */
function tokenFactsOf(data: unknown): TokenFacts | null {
  if (!isRecord(data) || !isWord(data["assetId"])) {
    return null;
  }
  const kind = small(data["kind"]);
  const decimals = data["decimals"];
  const cap = units(data["cap"]);
  const issued = units(data["issued"]);
  const burned = units(data["burned"]);
  const controller = wordOrNull(data["controller"]);
  const creator = wordOrNull(data["creator"]);
  if (
    kind === null ||
    typeof data["symbol"] !== "string" ||
    !isTokenDecimals(decimals) ||
    cap === null ||
    issued === null ||
    burned === null ||
    burned > issued ||
    controller === undefined ||
    creator === undefined
  ) {
    return null;
  }
  return {
    assetId: lower(data["assetId"]) as Hex,
    kind,
    symbol: data["symbol"],
    decimals,
    cap,
    issued,
    burned,
    controller,
    creator,
    createdMs: small(data["createdMs"]),
    testAsset: data["testAsset"] === true,
  };
}

/**
 * One token by its ID: null when the chain has none by that ID (404);
 * "unknown" when the chain didn't answer or gave an answer that doesn't fit.
 */
export async function readToken(
  assetId: string,
  signal?: AbortSignal
): Promise<TokenFacts | "unknown" | null> {
  if (!isWord(assetId)) {
    return null;
  }
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/assets/${lower(assetId)}`,
      { signal, query: HEAD, nullOn404: true }
    );
    if (data === null) {
      return null;
    }
    return tokenFactsOf(data) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** One row of a wallet's tokens: what it holds of one asset. */
export interface HeldToken {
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
function heldTokensOf(data: unknown, limit = HELD_PAGE): HeldTokens | null {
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
  return { rows: held, partial: held.length >= limit };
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

/** The word one below `assetId`, so a page that starts after it begins with it. */
function below(assetId: string): string {
  return `0x${(BigInt(assetId) - 1n).toString(16).padStart(64, "0")}`;
}

/**
 * What `wallet` holds of `assetId` alone, in base units: a page of one row
 * that starts one below the ID, so a wallet that holds many assets still
 * reads it. "unknown" when the chain didn't answer.
 */
export async function readHeldAmount(
  wallet: string,
  assetId: string,
  signal?: AbortSignal
): Promise<bigint | "unknown"> {
  if (!isAddress(wallet) || !isWord(assetId) || /^0x0{64}$/.test(assetId)) {
    return "unknown";
  }
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/assets/by-wallet/${lower(wallet)}`,
      {
        signal,
        query: { ...HEAD, after: below(assetId), limit: 1 },
        nullOn404: true,
      }
    );
    const held = heldTokensOf(data, 1);
    if (held === null) {
      return "unknown";
    }
    const row = held.rows.find((r) => r.assetId === lower(assetId));
    return row?.amount ?? 0n;
  } catch {
    return "unknown";
  }
}

/**
 * What making a token costs beside the transaction's fee, in base units of
 * $fake6529, from GET /v1/ops: null where the chain doesn't make tokens,
 * "unknown" for an answer that doesn't fit.
 */
function tokenCreateFeeOf(data: unknown): bigint | "unknown" | null {
  if (!isRecord(data) || !("assetCreateFee" in data)) {
    return "unknown";
  }
  const fee = data["assetCreateFee"];
  return fee === null ? null : (units(fee) ?? "unknown");
}

export async function readTokenCreateFee(
  signal?: AbortSignal
): Promise<bigint | "unknown" | null> {
  try {
    return tokenCreateFeeOf(
      await chainGatewayGet<unknown>("/v1/ops", { signal })
    );
  } catch {
    return "unknown";
  }
}

/** An identity as the token screens need it. */
interface IssuerFacts {
  readonly wallets: readonly Hex[];
  /**
   * The identities whose tokens it issues: itself, and each identity
   * merged into it, which it acts for where the chain's heir rule runs.
   */
  readonly actsFor: readonly Hex[];
}

/** The identity read's data, checked; null for an answer that doesn't fit. */
function issuerFactsOf(data: unknown): IssuerFacts | null {
  if (!isRecord(data) || !isWord(data["principalId"])) {
    return null;
  }
  const wallets = data["wallets"];
  const mergedFrom = data["mergedFrom"] ?? [];
  if (
    !Array.isArray(wallets) ||
    !wallets.every(isAddress) ||
    !Array.isArray(mergedFrom) ||
    !mergedFrom.every(isWord)
  ) {
    return null;
  }
  return {
    wallets: wallets.map((w) => lower(w) as Hex),
    actsFor: [data["principalId"], ...mergedFrom].map((p) => lower(p) as Hex),
  };
}

/**
 * Identity `identity`'s wallets and the identities it acts for; null when
 * the chain has none by that ID, "unknown" when it didn't answer.
 */
export async function readIssuer(
  identity: string,
  signal?: AbortSignal
): Promise<IssuerFacts | "unknown" | null> {
  if (!isWord(identity)) {
    return null;
  }
  try {
    const data = await chainGatewayGet<unknown>(
      `/v1/identities/${lower(identity)}`,
      { signal, query: HEAD, nullOn404: true }
    );
    if (data === null) {
      return null;
    }
    return issuerFactsOf(data) ?? "unknown";
  } catch {
    return "unknown";
  }
}

/** Whether an identity that acts for `actsFor` controls `token`. */
export const controls = (
  token: TokenFacts,
  actsFor: readonly string[]
): boolean =>
  token.controller !== null &&
  actsFor.some((p) => lower(p) === token.controller);

/** The tokens an identity can issue more of, as one read finds them. */
interface IssuableTokens {
  readonly tokens: readonly TokenFacts[];
  /** True when a wallet's page was full or more than `most` were held. */
  readonly partial: boolean;
}

/**
 * The tokens an identity can issue more of, among those its wallets hold:
 * each created token a wallet of it holds, read on its own, kept where the
 * identity controls it, it is no test token and its cap leaves room. A
 * token whose whole supply is unissued sits in no wallet, so a screen also
 * takes a token by its ID. At most `most` tokens are read.
 */
export async function readIssuableTokens(
  issuer: IssuerFacts,
  signal?: AbortSignal,
  most = 50
): Promise<IssuableTokens | "unknown"> {
  const held = await Promise.all(
    issuer.wallets.map((wallet) => readHeldTokens(wallet, signal))
  );
  if (held.includes("unknown")) {
    return "unknown";
  }
  const pages = held as HeldTokens[];
  const created = [
    ...new Set(
      pages.flatMap((h) =>
        h.rows
          .filter((row) => row.kind === TOKEN_KIND.CREATED)
          .map((row) => row.assetId)
      )
    ),
  ];
  const tokens = await Promise.all(
    created.slice(0, most).map((id) => readToken(id, signal))
  );
  if (tokens.includes("unknown")) {
    return "unknown";
  }
  return {
    tokens: (tokens as (TokenFacts | null)[]).filter(
      (token): token is TokenFacts =>
        token !== null &&
        token.kind === TOKEN_KIND.CREATED &&
        !token.testAsset &&
        controls(token, issuer.actsFor) &&
        token.cap > token.issued
    ),
    partial: pages.some((h) => h.partial) || created.length > most,
  };
}
