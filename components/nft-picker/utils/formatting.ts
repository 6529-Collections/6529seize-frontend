import { formatDecimalString } from "@/i18n/format";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/token-picker";
import type { TokenRange, Suggestion } from "../types";
import { shortenAddress } from "@/helpers/address.helpers";
import { BIGINT_ZERO } from "./constants";

export function formatCanonical(ranges: TokenRange[]): string {
  return ranges
    .map((range) =>
      range.start === range.end
        ? range.start.toString()
        : `${range.start.toString()}-${range.end.toString()}`
    )
    .join(",");
}

export function formatBigIntWithSeparators(value: bigint): string {
  if (value < BIGINT_ZERO) {
    throw new Error("formatBigIntWithSeparators expects non-negative values");
  }
  const digits = value.toString();

  if (digits.length <= 3) {
    return digits;
  }

  let formatted = "";
  for (let index = 0; index < digits.length; index += 1) {
    const char = digits[digits.length - 1 - index];
    if (index > 0 && index % 3 === 0) {
      formatted = `,${formatted}`;
    }
    formatted = `${char}${formatted}`;
  }

  return formatted;
}

export function formatFloor(
  value: number | null | undefined,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "—";
  }
  const normalized = Math.max(value, 0);
  if (normalized >= 1) {
    return formatDecimalString(locale, normalized.toFixed(2));
  }
  return formatDecimalString(locale, normalized.toFixed(3));
}

export function getSuggestionOptionLabel(
  suggestion: Suggestion,
  locale: SupportedLocale = DEFAULT_LOCALE
): string {
  const mainLabel = suggestion.name ?? shortenAddress(suggestion.address);
  const labelParts = [mainLabel];
  const shortAddress = shortenAddress(suggestion.address);
  if (shortAddress && shortAddress !== mainLabel) {
    labelParts.push(shortAddress);
  }
  if (suggestion.tokenType) {
    labelParts.push(suggestion.tokenType);
  }
  if (
    typeof suggestion.floorPriceEth === "number" &&
    !Number.isNaN(suggestion.floorPriceEth)
  ) {
    labelParts.push(
      t(locale, "tokenPicker.suggestions.floor", {
        price: formatFloor(suggestion.floorPriceEth, locale),
      })
    );
  }
  if (suggestion.totalSupply) {
    labelParts.push(
      t(locale, "tokenPicker.suggestions.supply", {
        count: formatDecimalString(locale, String(suggestion.totalSupply)),
      })
    );
  }
  if (suggestion.safelist === "verified") {
    labelParts.push(t(locale, "tokenPicker.suggestions.verified"));
  }
  if (suggestion.isSpam) {
    labelParts.push(t(locale, "tokenPicker.suggestions.spam"));
  }
  return labelParts.join(" • ");
}
