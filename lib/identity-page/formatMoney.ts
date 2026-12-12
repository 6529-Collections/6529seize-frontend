import { formatDecimalString } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

/**
 * A $fake6529 amount with at least two decimals, as the validator app
 * shows money: "15,680.50", "3,200.00", "0.00". Digits past the second
 * are kept, never rounded away.
 */
export function formatMoney(locale: SupportedLocale, value: string): string {
  const [whole = "0", fraction = ""] = value.trim().split(".");
  return formatDecimalString(locale, `${whole}.${fraction.padEnd(2, "0")}`);
}
