import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";

const VALIDATOR_SINCE_DATE_FORMAT = {
  month: "long",
  day: "numeric",
  year: "numeric",
} satisfies Intl.DateTimeFormatOptions;

/**
 * Returns the API's `validator_since` when it is a usable time, else null.
 * The API leaves the field out for an identity that is not a validator now.
 */
export function toValidatorSince(
  value: number | null | undefined
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  return Number.isNaN(new Date(value).getTime()) ? null : value;
}

/**
 * Formats `validator_since`, 00:00 UTC of the validator's first day, as that
 * UTC calendar day: "November 13, 2026" in en-US. In the viewer's zone, anyone
 * west of UTC would see the day before.
 */
export function formatValidatorSinceDate(
  locale: SupportedLocale,
  validatorSince: number
): string {
  return formatUtcDate(locale, validatorSince, VALIDATOR_SINCE_DATE_FORMAT);
}

/**
 * Carries `validator_since` from an identity onto a profile built from it, so
 * the validator badge shows wherever the artist badge does. Spread the result;
 * it is empty when the identity is not a validator.
 */
export function pickValidatorSince(
  identity: { readonly validator_since?: number | undefined } | null | undefined
): { readonly validator_since?: number } {
  const validatorSince = identity?.validator_since;
  return validatorSince === undefined
    ? {}
    : { validator_since: validatorSince };
}
