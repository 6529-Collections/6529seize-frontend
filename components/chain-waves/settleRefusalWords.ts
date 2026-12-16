import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import type { CountRefusal } from "@/lib/chain-waves/settlementWriter";

/**
 * This site's own refusals of a count, by the name the writer gives each
 * (settlementWriter.ts's COUNT_REFUSALS). A decision that isn't on the 6529
 * Network reads as the network's own NOT_FOUND does.
 */
const OWN_REFUSAL_KEYS: Readonly<Record<CountRefusal, MessageKey>> = {
  NOT_ON_CHAIN: "chainIdentity.waves.settle.refused.NOT_FOUND",
  NO_RESULT_TIMES: "chainIdentity.waves.settle.own.noResultTimes",
  NOT_DUE: "chainIdentity.waves.settle.own.notDue",
  COUNTED_MEANWHILE: "chainIdentity.waves.settle.own.countedMeanwhile",
  FEE_SHORT: "chainIdentity.waves.settle.own.feeShort",
  LATE_DRAFT: "chainIdentity.waves.settle.own.lateDraft",
  COUNT_HELD: "chainIdentity.waves.settle.own.held",
  COUNT_HELD_UNSENT: "chainIdentity.waves.settle.own.heldUnsent",
};

/**
 * The 6529 Network's refusals of a count of a decision's result
 * (SETTLEMENT_REQUEST's checks), by name: 0x1002 NOT_FOUND,
 * 0x2606 DECISION_NOT_OPEN and 0x261B RESULT_NOT_DUE, which a count that
 * lands after another closed the result meets. Then this site's own.
 */
const SETTLE_REFUSAL_KEYS: ReadonlyMap<string, MessageKey> = new Map<
  string,
  MessageKey
>([
  ["NOT_FOUND", "chainIdentity.waves.settle.refused.NOT_FOUND"],
  ["DECISION_NOT_OPEN", "chainIdentity.waves.settle.refused.DECISION_NOT_OPEN"],
  ["RESULT_NOT_DUE", "chainIdentity.waves.settle.refused.RESULT_NOT_DUE"],
  ...Object.entries(OWN_REFUSAL_KEYS),
]);

/**
 * A count's own words for the 6529 Network's refusal of it, or for this
 * site's, by the refusal's name, or undefined for the shared sentences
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
