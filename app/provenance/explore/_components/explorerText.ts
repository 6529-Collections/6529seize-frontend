import type { Hex } from "viem";
import {
  formatInteger,
  formatUtcDate,
  selectPluralCategory,
} from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-explorer";
import { cidToString } from "@/lib/provenance-core/cid";
import { ALGORITHMS } from "@/lib/provenance-core/verify";
import type { CheckReason, CheckStatus } from "@/lib/provenance-site/explorer";

export function integer(
  locale: SupportedLocale,
  value: number | bigint
): string {
  return formatInteger(locale, Number(value));
}

/** The key for a count, by the locale's plural rule: `one` for a count such as 1, `other` otherwise. */
export function pluralKey(
  locale: SupportedLocale,
  count: number,
  keys: { readonly one: MessageKey; readonly other: MessageKey }
): MessageKey {
  return selectPluralCategory(locale, count) === "one" ? keys.one : keys.other;
}

/** A Unix time in seconds as a UTC date and time, such as "4 December 2026, 18:02 UTC". */
export function utcTime(
  locale: SupportedLocale,
  seconds: number | bigint
): string {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0)
    return t(locale, "provenance.explorer.none");
  const time = formatUtcDate(locale, value * 1000, {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return t(locale, "provenance.explorer.utcTime", { time });
}

/** A hash or address shortened for a row, as 0x1234…abcd; the full value goes in a title. */
export function shortHex(value: string): string {
  return value.length <= 14 ? value : `${value.slice(0, 8)}…${value.slice(-6)}`;
}

/** A CID in its usual text form, or "None" for an empty one. */
export function cidText(locale: SupportedLocale, cid: Hex): string {
  if (cid === "0x") return t(locale, "provenance.explorer.none");
  try {
    return cidToString(cid);
  } catch {
    return cid;
  }
}

export function algorithmName(
  locale: SupportedLocale,
  algorithm: number
): string {
  return (
    ALGORITHMS[algorithm] ??
    t(locale, "provenance.explorer.history.unknownAlgorithm", { id: algorithm })
  );
}

export const STATUS_KEYS: Record<CheckStatus | "notChecked", MessageKey> = {
  matches: "provenance.explorer.check.status.matches",
  mismatch: "provenance.explorer.check.status.mismatch",
  unfetchable: "provenance.explorer.check.status.unfetchable",
  uncheckable: "provenance.explorer.check.status.uncheckable",
  notChecked: "provenance.explorer.check.status.notChecked",
};

export const REASON_KEYS: Record<CheckReason, MessageKey> = {
  match: "provenance.explorer.check.reason.match",
  "match-no-cid": "provenance.explorer.check.reason.matchNoCid",
  deleted: "provenance.explorer.check.reason.deleted",
  "no-location": "provenance.explorer.check.reason.noLocation",
  "too-large": "provenance.explorer.check.reason.tooLarge",
  "unknown-form": "provenance.explorer.check.reason.unknownForm",
  "cid-unchecked": "provenance.explorer.check.reason.cidUnchecked",
  "unknown-algorithm": "provenance.explorer.check.reason.unknownAlgorithm",
  "digest-mismatch": "provenance.explorer.check.reason.digestMismatch",
  "cid-mismatch": "provenance.explorer.check.reason.cidMismatch",
  "not-canonical": "provenance.explorer.check.reason.notCanonical",
  invalid: "provenance.explorer.check.reason.invalid",
  "no-copy": "provenance.explorer.check.reason.noCopy",
};

/** The host of a gateway URL, for "from ipfs.6529.io". */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
