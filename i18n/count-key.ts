import { selectPluralCategory } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, type MessageKey } from "@/i18n/messages";

/**
 * Choose copy using the original count, before display formatting. Integer
 * counts in our current locales use the plural copy for “many” and “other”.
 * Supply “few” for labels that need a distinct form (e.g. 2 or 22 in Russian).
 * Keep exact-one branches separate when a sentence contains a literal 1.
 */
export function selectCountKey<Key extends MessageKey>(
  locale: MessageLocale,
  count: number | null | undefined,
  keys: {
    readonly one: Key;
    readonly other: Key;
    readonly few?: Key;
  }
): Key {
  if (count === null || count === undefined) return keys.other;
  if (locale === "en-US") return count === 1 ? keys.one : keys.other;
  const category = selectPluralCategory(locale, count);
  const plural = category === "few" ? (keys.few ?? keys.other) : keys.other;
  const key = category === "one" ? keys.one : plural;
  if (getMessageLocale(locale, key) === "en-US") {
    return count === 1 ? keys.one : keys.other;
  }
  return key;
}
