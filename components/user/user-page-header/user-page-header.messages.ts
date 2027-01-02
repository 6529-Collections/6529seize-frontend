import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { displayHandle } from "@/helpers/chainHandle";
import {
  formatDate,
  formatInteger,
  formatNumber,
  formatUtcDate,
  selectPluralCategory,
} from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

type UserProfileHeaderMessageKey = Extract<
  MessageKey,
  `user.profileHeader.${string}`
>;

type MessageParams = Record<string, string | number>;

function levelPointsKey(locale: MessageLocale, amount: number) {
  return `identityPage.scale.points.${selectPluralCategory(locale, amount)}` as const;
}

// The pinned translations still describe a dot. Use the English hint for
// the chart's new marker until translations for the number are available.
export const SELECTED_LEVEL_HINT =
  "The white number belongs to the selected level.";

export function levelGap<Value>(
  locale: MessageLocale,
  needed: number,
  count: Value,
  nextLevel: number
) {
  const level = formatInteger(locale, nextLevel);
  if (getMessageLocale(locale, "identityPage.scale.gap") === DEFAULT_LOCALE) {
    return [count, ` left to Level ${level}`];
  }
  return tRich(locale, "identityPage.scale.gap", {
    count: tRich(locale, levelPointsKey(locale, needed), { count }),
    level,
  });
}

export function levelPoints(
  locale: MessageLocale,
  amount: number,
  count: string
) {
  return t(locale, levelPointsKey(locale, amount), { count });
}

export function levelStepCost(locale: MessageLocale, amount: number) {
  if (
    getMessageLocale(locale, "identityPage.scale.stepSummary") ===
    DEFAULT_LOCALE
  ) {
    return `${formatInteger(locale, amount)} whole step`;
  }
  return levelPoints(
    locale,
    amount,
    formatNumber(locale, amount, { signDisplay: "always" })
  );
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
  if (profile.handle) return displayHandle(profile.handle);
  return profile.display || fallback;
}
