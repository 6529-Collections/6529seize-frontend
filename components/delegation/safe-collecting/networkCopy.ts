import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { SAFE_COLLECTING_NETWORK_MESSAGES } from "@/i18n/namespaces/safe-collecting-network";

const NETWORK_KEYS: ReadonlySet<string> = new Set(
  Object.keys(SAFE_COLLECTING_NETWORK_MESSAGES)
);

/**
 * Safe Collecting copy for `key` (without the `safeCollecting.` prefix). Once
 * identities live on the 6529 Network (`network`), a
 * `safeCollectingNetwork.<key>` message replaces the NFTDelegation wording
 * where one exists; every other key reads as before.
 */
export function safeCollectingCopy(
  locale: SupportedLocale,
  network: boolean,
  key: string,
  params?: Record<string, string | number>
): string {
  return networkCopy(
    locale,
    network,
    `safeCollectingNetwork.${key}`,
    `safeCollecting.${key}`,
    params
  );
}

/**
 * `networkKey` when identities live on the 6529 Network and that message
 * exists, otherwise `fallbackKey`.
 */
export function networkCopy(
  locale: SupportedLocale,
  network: boolean,
  networkKey: string,
  fallbackKey: string,
  params?: Record<string, string | number>
): string {
  const messageKey = (
    network && NETWORK_KEYS.has(networkKey) ? networkKey : fallbackKey
  ) as MessageKey;
  return t(locale, messageKey, params);
}
