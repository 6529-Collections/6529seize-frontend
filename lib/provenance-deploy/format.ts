import { formatDecimalString } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

const MICRO = 10n ** 12n;

/**
 * An amount of a chain's coin, given in wei (10^-18 of a coin), with at most six decimals. A cost
 * rounds up, so the page never shows less than the wallet can be charged; a balance rounds down,
 * so it never shows more than the wallet holds.
 */
export function formatCoin(
  locale: SupportedLocale,
  wei: bigint,
  rounding: "up" | "down"
): string {
  const micro = rounding === "up" ? (wei + MICRO - 1n) / MICRO : wei / MICRO;
  const whole = micro / 1_000_000n;
  const fraction = (micro % 1_000_000n)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/u, "");
  return formatDecimalString(
    locale,
    fraction === "" ? whole.toString() : `${whole}.${fraction}`
  );
}
