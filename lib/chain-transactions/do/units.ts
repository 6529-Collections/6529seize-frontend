import "@/i18n/namespaces/transactions";

import { parseAmount } from "../send";

/**
 * Amounts with their own decimal places, as a /transactions/do screen
 * reads and writes them: typed "1,234.5" to base units, and base units
 * back, exactly, every place they have.
 */

/** The network currency's places, and the most an amount may have. */
export const CURRENCY_DECIMALS = 18;

/** Digits without their trailing zeros, read once from the end. */
function withoutTrailingZeros(digits: string): string {
  let end = digits.length;
  while (end > 0 && digits[end - 1] === "0") {
    end -= 1;
  }
  return digits.slice(0, end);
}

/** An amount in base units, written exactly: "1,234.5" for 1234.5. */
export function exactAmount(
  units: bigint,
  decimals: number = CURRENCY_DECIMALS
): string {
  const sign = units < 0n ? "-" : "";
  const size = units < 0n ? -units : units;
  const scale = 10n ** BigInt(decimals);
  const whole = (size / scale).toLocaleString("en-US");
  const fraction =
    decimals === 0
      ? ""
      : withoutTrailingZeros((size % scale).toString().padStart(decimals, "0"));
  return [sign, whole, fraction === "" ? "" : ".", fraction].join("");
}

/** A typed amount's reading: its base units, or the words for its problem. */
type UnitsRead =
  | { readonly units: bigint }
  | { readonly problem: string; readonly values?: { readonly places: number } };

/**
 * A typed amount in base units of an asset with `decimals` places, read
 * as Send reads $fake6529 (send.ts parseAmount), with no more places
 * than the asset has. Too many places is said in the asset's own places,
 * even past the 18 Send's words name.
 */
export function unitsOf(text: string, decimals: number): UnitsRead {
  if (
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > CURRENCY_DECIMALS
  ) {
    return { problem: "transactions.doScreen.cantFill" };
  }
  const tooMany: UnitsRead =
    decimals === 0
      ? { problem: "transactions.doScreen.problem.whole" }
      : {
          problem: "transactions.doScreen.problem.places",
          values: { places: decimals },
        };
  const read = parseAmount(text);
  if ("problem" in read) {
    return read.problem === "transactions.send.amount.places"
      ? tooMany
      : { problem: read.problem };
  }
  const drop = 10n ** BigInt(CURRENCY_DECIMALS - decimals);
  return read.units % drop === 0n ? { units: read.units / drop } : tooMany;
}
