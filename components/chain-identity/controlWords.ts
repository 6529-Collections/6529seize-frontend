import { formatUtcDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  appliesFromMs,
  DAY_MS,
  lapseReason,
  type ControlKind,
  type LapseReason,
} from "@/lib/chain-identity/controlChanges";

/**
 * The words for the identity control rule's waiting changes (rule version
 * 11), shared by the Wallets section's lists and rows.
 */

/** A UTC day, as a change applies from 00:00 UTC on it. */
const UTC_DAY: Intl.DateTimeFormatOptions = { dateStyle: "long" };

/** A day, in UTC: the one a waiting change applies on, after 00:00 UTC. */
export const utcDayText = (locale: SupportedLocale, ms: number): string =>
  formatUtcDate(locale, ms, UTC_DAY);

/** The day a change due at `dueMs` applies, after 00:00 UTC. */
export const appliesOnText = (locale: SupportedLocale, dueMs: number): string =>
  utcDayText(locale, appliesFromMs(dueMs));

/** A wait in whole days, rounded up as the chain counts them: "7 days". */
export const waitDaysText = (locale: SupportedLocale, ms: number): string =>
  new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "day",
    unitDisplay: "long",
  }).format(Math.ceil(ms / DAY_MS));

const REASON_KEYS: Readonly<Record<LapseReason, MessageKey>> = {
  identity: "chainIdentity.waiting.reason.identity",
  policy: "chainIdentity.waiting.reason.policy",
  proposer: "chainIdentity.waiting.reason.proposer",
  walletBound: "chainIdentity.waiting.reason.walletBound",
  rejoinWait: "chainIdentity.waiting.reason.rejoinWait",
  identityFull: "chainIdentity.waiting.reason.identityFull",
  walletGone: "chainIdentity.waiting.reason.walletGone",
  lastWallet: "chainIdentity.waiting.reason.lastWallet",
  memberGone: "chainIdentity.waiting.reason.memberGone",
  walletRule: "chainIdentity.waiting.reason.walletRule",
};

/** A lapsed change's reason in this site's words, never the node's code. */
export function lapsedReasonText(
  locale: SupportedLocale,
  reasonCode: number
): string {
  const reason = lapseReason(reasonCode);
  return t(
    locale,
    reason === null
      ? "chainIdentity.wallets.reasonUnknown"
      : REASON_KEYS[reason]
  );
}

/** A waiting change: what it does, and the day. */
export const WAITING_KEYS: Readonly<Record<ControlKind, MessageKey>> = {
  join: "chainIdentity.waiting.join",
  remove: "chainIdentity.waiting.remove",
  firstPolicy: "chainIdentity.waiting.firstPolicy",
  other: "chainIdentity.waiting.other",
};

/** A change that didn't apply: what it was, the day, and why. */
export const LAPSED_KEYS: Readonly<Record<ControlKind, MessageKey>> = {
  join: "chainIdentity.waiting.lapsed.join",
  remove: "chainIdentity.waiting.lapsed.remove",
  firstPolicy: "chainIdentity.waiting.lapsed.firstPolicy",
  other: "chainIdentity.waiting.lapsed.other",
};

/** What a cancel undoes, inside "This wallet cancels {change}." */
export const WHAT_KEYS: Readonly<Record<ControlKind, MessageKey>> = {
  join: "chainIdentity.waiting.what.join",
  remove: "chainIdentity.waiting.what.remove",
  firstPolicy: "chainIdentity.waiting.what.firstPolicy",
  other: "chainIdentity.waiting.what.other",
};
