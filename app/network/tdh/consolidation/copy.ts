import { fill } from "@/components/explained/i18n";
import "@/i18n/namespaces/safe-collecting-network";
import type { SupportedLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages";

/** A Your wallets string (`explained.tdh.wallets.*`), every placeholder filled. */
export type WalletsKey = Extract<MessageKey, `explained.tdh.wallets.${string}`>;

export function wt(
  locale: SupportedLocale,
  key: WalletsKey,
  params: Readonly<Record<string, string | number>> = {}
): string {
  return fill(locale, key, params);
}

/**
 * A consolidation guide string for when identities live on the 6529 Network
 * (`safeCollectingNetwork.guide.*`): the 6529 Network guide copy.
 */
export type NetworkGuideKey = Extract<
  MessageKey,
  `safeCollectingNetwork.guide.${string}`
>;

export function nt(locale: SupportedLocale, key: NetworkGuideKey): string {
  return fill(locale, key);
}
