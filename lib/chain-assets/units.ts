import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

/**
 * A token's amounts in its own units. The chain keeps every amount as
 * whole base units; a token shows them with the decimal places it was
 * made with, read from the chain with the token (GET /v1/assets/{id}).
 * Nothing here assumes 18: $fake6529 has 18, a token has 0 to 18.
 */

/** The most decimal places a token can have (chain-tx `asset_ops.rs`). */
export const MAX_TOKEN_DECIMALS = 18;

/** Whether `decimals` is a token's decimal places as the chain allows them. */
export const isTokenDecimals = (decimals: unknown): decimals is number =>
  typeof decimals === "number" &&
  Number.isInteger(decimals) &&
  decimals >= 0 &&
  decimals <= MAX_TOKEN_DECIMALS;

/**
 * `units` base units of a token with `decimals` places, exactly: the whole
 * part grouped in threes, then every place the amount has, trailing zeros
 * left off. "1,234.5" for 1234500 at 3 places; "7" for 7 at 0.
 */
export function tokenAmountText(units: bigint, decimals: number): string {
  if (!isTokenDecimals(decimals) || units < 0n) {
    throw new RangeError("not a token amount");
  }
  const scale = 10n ** BigInt(decimals);
  const whole = (units / scale).toLocaleString("en-US");
  if (decimals === 0) {
    return whole;
  }
  const fraction = (units % scale)
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");
  return fraction === "" ? whole : `${whole}.${fraction}`;
}

/** What parseTokenAmount gives: base units, or the problem in words. */
export type ParsedTokenAmount =
  | { readonly units: bigint }
  | {
      readonly problem: MessageKey;
      readonly values?: Readonly<Record<string, string | number>>;
    };

/** "1,234,567": groups of three after the first, which has one to three. */
function groupsOk(text: string): boolean {
  const [head = "", ...tail] = text.split(",");
  return (
    /^\d{1,3}$/.test(head) &&
    tail.length > 0 &&
    tail.every((group) => /^\d{3}$/.test(group))
  );
}

/**
 * An amount of a token with `decimals` places, as typed, in base units:
 * digits with an optional point, commas only between groups of three. Past
 * the token's places a fraction takes zeros ("1.50" for a token of one
 * place), never other digits. Zero is a problem: every amount a token
 * transaction carries is 1 or more.
 */
export function parseTokenAmount(
  text: string,
  decimals: number
): ParsedTokenAmount {
  if (!isTokenDecimals(decimals)) {
    throw new RangeError("not a token's decimal places");
  }
  const raw = text.trim();
  if (raw === "") {
    return { problem: "transactions.send.amount.enter" };
  }
  const [whole = "", ...rest] = raw.split(".");
  const digitsOnly = whole.replace(/,/g, "");
  const fraction = rest[0] ?? "";
  if (
    rest.length > 1 ||
    fraction.includes(",") ||
    (whole.includes(",") && !groupsOk(whole)) ||
    !/^\d*$/.test(digitsOnly) ||
    !/^\d*$/.test(fraction) ||
    (digitsOnly === "" && fraction === "")
  ) {
    return { problem: "transactions.send.amount.digits" };
  }
  const significant = fraction.replace(/0+$/, "");
  if (significant.length > decimals) {
    return decimals === 0
      ? { problem: "transactions.do.token.amount.whole" }
      : {
          problem: "transactions.do.token.amount.smallest",
          values: { smallest: tokenAmountText(1n, decimals) },
        };
  }
  const scale = 10n ** BigInt(decimals);
  const units =
    BigInt(digitsOnly === "" ? "0" : digitsOnly) * scale +
    BigInt(significant.padEnd(decimals, "0") || "0");
  return units === 0n
    ? { problem: "transactions.send.amount.zero" }
    : { units };
}
