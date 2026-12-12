import { formatDecimalString } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * A $fake6529 amount with two decimals, rounded down, as the validator app
 * shows money: "15,680.50", "3,200.00", "0.00". Rounding down never shows a
 * cent the wallet doesn't hold. Sum amounts exactly before formatting them.
 */
export function formatMoney(locale: SupportedLocale, value: string): string {
  const [whole = "0", fraction = ""] = value.trim().split(".");
  const cents = fraction.padEnd(2, "0").slice(0, 2);
  return formatDecimalString(locale, `${whole}.${cents}`);
}
