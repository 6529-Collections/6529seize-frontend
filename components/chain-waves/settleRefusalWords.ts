import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

/**
 * The 6529 Network's refusals of a count of a decision's result
 * (SETTLEMENT_REQUEST's checks), by name: 0x1002 NOT_FOUND,
 * 0x2606 DECISION_NOT_OPEN and 0x261B RESULT_NOT_DUE, which a count that
 * lands after another closed the result meets.
 */
const SETTLE_REFUSAL_KEYS: ReadonlyMap<string, MessageKey> = new Map([
  ["NOT_FOUND", "chainIdentity.waves.settle.refused.NOT_FOUND"],
  ["DECISION_NOT_OPEN", "chainIdentity.waves.settle.refused.DECISION_NOT_OPEN"],
  ["RESULT_NOT_DUE", "chainIdentity.waves.settle.refused.RESULT_NOT_DUE"],
]);

/**
 * A count's own words for the 6529 Network's refusal of it, by the
 * refusal's name, or undefined for the shared sentences
 * (`chainWavesErrorMessage`'s `refusalFor`).
 */
export function settleRefusalWords(
  locale: SupportedLocale
): (name: string) => string | undefined {
  return (name) => {
    const key = SETTLE_REFUSAL_KEYS.get(name);
    return key === undefined ? undefined : t(locale, key);
  };
}
