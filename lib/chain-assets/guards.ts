import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { Say } from "@/lib/chain-transactions/send";
import { TRANSFER_PARAMS } from "@/lib/chain/codec/transferRules";
import { ASSET_SYMBOL_MAX } from "@/lib/chain/codec/families/assets";

import { controls, SUPPLY_MODE, TOKEN_KIND, type TokenFacts } from "./reads";
import {
  isTokenDecimals,
  MAX_TOKEN_DECIMALS,
  parseTokenAmount,
  tokenAmountText,
} from "./units";

/**
 * The token screens' checks, before any draft: the refusals the chain
 * would give that the page can already see in what it read, in the
 * records' own words, and the create form's fields against the chain's
 * rules for them. Pure: the screen reads and passes what it read.
 */

/** The record's own words for the chain refusing `op` with result `name`. */
export const refused = (op: string, name: string): Say => ({
  tone: "bad",
  key: `transactions.records.${op}.refused.${name}` as MessageKey,
});

const bad = (
  key: MessageKey,
  values?: Readonly<Record<string, string | number>>
): Say =>
  values === undefined ? { tone: "bad", key } : { tone: "bad", key, values };

/** Whether `text` writes zero: zeros, with at most one point among them. */
const isZeroText = (text: string): boolean =>
  /^[0.]+$/.test(text) && text.includes("0") && text.split(".").length <= 2;

/** What is left to issue under a token's cap. */
export const roomOf = (token: TokenFacts): bigint =>
  token.cap > token.issued ? token.cap - token.issued : 0n;

/**
 * Why an identity that acts for `actsFor` (readIssuer) can't issue more of
 * `asset`, as the chain would refuse it (chain-exec `handlers/asset.rs`
 * mint, in its order); null when it can. A token with a fixed supply has
 * no controller.
 */
export function tokenMintGuard(
  asset: TokenFacts | null,
  actsFor: readonly string[]
): Say | null {
  if (asset === null) {
    return refused("ASSET_MINT", "NOT_FOUND");
  }
  if (asset.kind !== TOKEN_KIND.CREATED) {
    return refused("ASSET_MINT", "ASSET_KIND");
  }
  if (asset.testAsset) {
    return refused("ASSET_MINT", "TEST_ASSET");
  }
  if (!controls(asset, actsFor)) {
    return refused("ASSET_MINT", "NOT_AUTHORIZED_FOR_OBJECT");
  }
  return roomOf(asset) === 0n ? refused("ASSET_MINT", "SUPPLY_CAP") : null;
}

/** An amount to issue past what the cap leaves, as the chain refuses it. */
export function tokenMintAmountGuard(
  token: TokenFacts,
  units: bigint
): Say | null {
  return units > roomOf(token) ? refused("ASSET_MINT", "SUPPLY_CAP") : null;
}

/**
 * Why a wallet holding `held` base units of `asset` can't burn any, as the
 * chain would refuse it (chain-exec `handlers/asset.rs` burn); null when it
 * can. A test token can still be burned.
 */
export function tokenBurnGuard(
  asset: TokenFacts | null,
  held: bigint
): Say | null {
  if (asset === null) {
    return refused("ASSET_BURN", "NOT_FOUND");
  }
  if (asset.kind !== TOKEN_KIND.CREATED) {
    return refused("ASSET_BURN", "ASSET_KIND");
  }
  return held > 0n ? null : refused("ASSET_BURN", "INSUFFICIENT_BALANCE");
}

/** An amount to burn past what the wallet holds, as the chain refuses it. */
export function tokenBurnAmountGuard(held: bigint, units: bigint): Say | null {
  return units > held ? refused("ASSET_BURN", "INSUFFICIENT_BALANCE") : null;
}

/**
 * Burning `quantity` alike NFTs of one class, where `free` is what the
 * wallet holds of it that isn't in a listing (nftPicks.ts `freeUnits`):
 * the chain refuses more than that. Null when it covers them.
 */
export function nftBurnQuantityGuard(
  free: bigint,
  quantity: bigint
): Say | null {
  return quantity > free ? refused("NFT_BURN", "INSUFFICIENT_HOLDING") : null;
}

/**
 * Making a token costs `fee` $fake6529 beside the transaction's fee, from
 * the signing wallet; `spendable` is what it holds past the most the
 * transaction's fee can be. Null when it covers the cost.
 */
export function tokenCreateFeeGuard(
  fee: bigint,
  spendable: bigint
): Say | null {
  return fee > 0n && spendable < fee
    ? refused("ASSET_CREATE", "INSUFFICIENT_BALANCE")
    : null;
}

/** The create form as typed. */
export interface TokenCreateInput {
  readonly symbol: string;
  readonly decimals: string;
  readonly supply: "fixed" | "capped";
  readonly cap: string;
  /** Capped only: what is made now; empty for none. */
  readonly initial: string;
}

/** ASSET_CREATE's body fields the form gives, in base units. */
interface TokenCreateFields {
  readonly symbol: string;
  readonly decimals: number;
  readonly cap: bigint;
  readonly supplyMode: number;
  readonly initialSupply: bigint;
}

type TokenCreateCheck =
  | { readonly ok: true; readonly fields: TokenCreateFields }
  | {
      readonly ok: false;
      readonly problems: Readonly<
        Partial<Record<"symbol" | "decimals" | "cap" | "initial", Say>>
      >;
    };

/** Why a symbol isn't one the chain takes (asset_ops.rs check_create field 1). */
export function symbolProblem(symbol: string): Say | null {
  if (symbol === "") {
    return bad("transactions.do.token.symbol.enter");
  }
  if (new TextEncoder().encode(symbol).length > ASSET_SYMBOL_MAX) {
    return bad("transactions.do.token.symbol.long", { most: ASSET_SYMBOL_MAX });
  }
  if (!/^[A-Z0-9]+$/.test(symbol)) {
    return bad("transactions.do.token.symbol.letters");
  }
  if (symbol.includes("6529")) {
    return bad("transactions.do.token.symbol.has6529");
  }
  return symbol === "LP" ? bad("transactions.do.token.symbol.lp") : null;
}

/**
 * The create form, field by field, as the chain's step 6 checks
 * ASSET_CREATE (asset_ops.rs check_create): the symbol, 0 to 18 decimal
 * places, a cap of 1 to the chain's most, and for a capped supply what is
 * made now, at most the cap. A fixed supply makes the whole cap now.
 */
export function checkTokenCreate(input: TokenCreateInput): TokenCreateCheck {
  const problems: Partial<
    Record<"symbol" | "decimals" | "cap" | "initial", Say>
  > = {};
  const symbol = input.symbol.trim();
  const symbolSay = symbolProblem(symbol);
  if (symbolSay !== null) {
    problems.symbol = symbolSay;
  }
  const decimalsText = input.decimals.trim();
  const decimals = /^\d{1,2}$/.test(decimalsText) ? Number(decimalsText) : NaN;
  if (!isTokenDecimals(decimals)) {
    problems.decimals = bad("transactions.do.token.decimals.range", {
      most: MAX_TOKEN_DECIMALS,
    });
    return { ok: false, problems };
  }
  const max = TRANSFER_PARAMS.MAX_AMOUNT;
  let cap: bigint | null = null;
  const parsedCap = parseTokenAmount(input.cap, decimals);
  if ("problem" in parsedCap) {
    problems.cap = bad(parsedCap.problem, parsedCap.values);
  } else if (parsedCap.units > max) {
    problems.cap = bad("transactions.do.token.cap.over", {
      most: tokenAmountText(max, decimals),
    });
  } else {
    cap = parsedCap.units;
  }
  let initial: bigint | null = cap;
  if (input.supply === "capped") {
    initial = null;
    const typed = input.initial.trim();
    const parsed = parseTokenAmount(typed, decimals);
    if (typed === "" || isZeroText(typed)) {
      initial = 0n;
    } else if ("problem" in parsed) {
      problems.initial = bad(parsed.problem, parsed.values);
    } else if (cap !== null && parsed.units > cap) {
      problems.initial = bad("transactions.do.token.initial.over");
    } else {
      initial = parsed.units;
    }
  }
  if (Object.keys(problems).length > 0 || cap === null || initial === null) {
    return { ok: false, problems };
  }
  return {
    ok: true,
    fields: {
      symbol,
      decimals,
      cap,
      supplyMode:
        input.supply === "capped" ? SUPPLY_MODE.CAPPED : SUPPLY_MODE.FIXED,
      initialSupply: initial,
    },
  };
}
