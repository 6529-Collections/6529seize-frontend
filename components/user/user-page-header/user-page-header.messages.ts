import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { formatDate, formatUtcDate, selectPluralCategory } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

type UserProfileHeaderMessageKey = Extract<
  MessageKey,
  `user.profileHeader.${string}`
>;

type MessageParams = Record<string, string | number>;

export function levelPointsKey(locale: MessageLocale, amount: number) {
  return `identityPage.scale.points.${selectPluralCategory(locale, amount)}` as const;
}

export function levelPoints(
  locale: MessageLocale,
  amount: number,
  count: string
) {
  return t(locale, levelPointsKey(locale, amount), { count });
}

const MONTH_YEAR_FORMAT = {
  month: "short",
  year: "numeric",
} satisfies Intl.DateTimeFormatOptions;

export function getUserProfileHeaderMessage(
  locale: MessageLocale,
  key: UserProfileHeaderMessageKey,
  params: MessageParams = {}
): string {
  return t(locale, key, params);
}

export function formatUserProfileHeaderMonthYear(
  locale: MessageLocale,
  value: Date | string | number | null | undefined
): string {
  return formatDate(locale, value, MONTH_YEAR_FORMAT);
}

// The header's dates, "Validator since" and the 6529 Network date: a UTC day
// in the locale's medium style, "Sep 30, 2026" in en-US. The short month keeps
// each line on one line on a 320px phone.
const HEADER_DAY_FORMAT = {
  dateStyle: "medium",
} satisfies Intl.DateTimeFormatOptions;

// Formats in the same locale as getUserProfileHeaderMessage, so the date and
// the sentence around it never come from two languages.
export function formatUserProfileHeaderValidatorSince(
  locale: MessageLocale,
  validatorSince: number
): string {
  return formatUtcDate(locale, validatorSince, HEADER_DAY_FORMAT);
}

export function getUserProfileHeaderDisplayName(
  profile: ApiIdentity,
  fallback: string
): string {
  return profile.handle || profile.display || fallback;
}
