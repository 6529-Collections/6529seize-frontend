import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";

/** The 6529 Network's refusals of a wave settings change, by name. */
const CHAIN_REFUSAL_KEYS: ReadonlyMap<string, MessageKey> = new Map([
  [
    "NOT_AUTHORIZED_FOR_OBJECT",
    "waves.chainSettings.refusal.chainNotAuthorized",
  ],
  ["NO_CHANGE", "waves.chainSettings.refusal.chainNoChange"],
  ["NOT_FOUND", "waves.chainSettings.refusal.chainNotFound"],
  ["STALE_VERSION", "waves.chainSettings.refusal.stale"],
  ["WAVE_CLOSED", "waves.chainSettings.refusal.closed"],
]);

/**
 * A wave settings change's own words for the 6529 Network's refusal of it,
 * by the refusal's name, or undefined for the shared sentences
 * (`chainWavesErrorMessage`'s `refusalFor`). The save's toast and the
 * notice once its block moves on both use them.
 */
export function settingsRefusalWords(
  locale: SupportedLocale
): (name: string) => string | undefined {
  return (name) => {
    const key = CHAIN_REFUSAL_KEYS.get(name);
    return key === undefined ? undefined : t(locale, key);
  };
}
