/**
 * A token's amounts in its own units. The chain keeps every amount as
 * whole base units; a token shows them with the decimal places it was
 * made with, which the chain's reads give with the token. Nothing here
 * assumes 18: $fake6529 has 18, a token has 0 to 18.
 */

/** The most decimal places a token can have (chain-tx `asset_ops.rs`). */
const MAX_TOKEN_DECIMALS = 18;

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
