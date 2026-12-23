import { formatDecimalString, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/token-picker";

export function tokenCountForm(
  locale: SupportedLocale,
  count: bigint | number
) {
  // Keep the last six digits for Russian and the million rule without
  // rounding token counts outside the safe integer range.
  const value =
    typeof count === "bigint" && count > BigInt(Number.MAX_SAFE_INTEGER)
      ? 1_000_000 + Number(count % BigInt(1_000_000))
      : Number(count);
  const category = selectPluralCategory(locale, value);
  return category === "one" || category === "few" || category === "many"
    ? category
    : "other";
}

// The parser also serves non-UI callers. Preserve its raw messages and
// translate only known parser diagnostics at the rendering boundary.
export function tokenInputError(
  locale: SupportedLocale,
  message: string
): string {
  switch (message) {
    case "Token is empty":
      return t(locale, "tokenPicker.input.empty");
    case "Negative and signed values are not allowed":
      return t(locale, "tokenPicker.input.signed");
    case "Invalid token format":
      return t(locale, "tokenPicker.input.format");
    case "Invalid range expression":
      return t(locale, "tokenPicker.input.range");
  }
  const match =
    /^(Range|Selection) expands to (\d+) tokens, exceeding the limit of (\d+)\.$/.exec(
      message
    );
  if (!match) return message;
  return t(
    locale,
    match[1] === "Range"
      ? "tokenPicker.input.rangeLimit"
      : "tokenPicker.input.selectionLimit",
    {
      size: formatDecimalString(locale, match[2]),
      limit: formatDecimalString(locale, match[3]),
    }
  );
}
