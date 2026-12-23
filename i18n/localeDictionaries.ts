import type {
  DEFAULT_LOCALE,
  MessageLocale,
  RouteLocale,
} from "@/i18n/locales";
import type * as DeDEDictionary from "@/i18n/messages/de-DE";
import type * as EnGBDictionary from "@/i18n/messages/en-GB";
import type * as EsESDictionary from "@/i18n/messages/es-ES";
import type * as FrFRDictionary from "@/i18n/messages/fr-FR";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import { preferenceDictionaries } from "@/i18n/browserPreferenceDictionaries";

// Import as @/i18n/localeDictionaries. Turbopack uses the asynchronous
// localeDictionaries.browser.ts implementation in the browser.
export type NonDefaultLocale = Exclude<MessageLocale, typeof DEFAULT_LOCALE>;
export type LocaleDictionary = Partial<Record<MessageKey, string>>;

// Resolve only the requested dictionary. The module cache keeps repeated
// lookups synchronous without parsing every language for each server entry.
const routeDictionaries: Record<
  Exclude<RouteLocale, typeof DEFAULT_LOCALE>,
  LocaleDictionary
> = {
  get "en-GB"() {
    return (require("@/i18n/messages/en-GB") as typeof EnGBDictionary)
      .EN_GB_MESSAGES;
  },
  get "fr-FR"() {
    return (require("@/i18n/messages/fr-FR") as typeof FrFRDictionary)
      .FR_FR_MESSAGES;
  },
  get "es-ES"() {
    return (require("@/i18n/messages/es-ES") as typeof EsESDictionary)
      .ES_ES_MESSAGES;
  },
  get "de-DE"() {
    return (require("@/i18n/messages/de-DE") as typeof DeDEDictionary)
      .DE_DE_MESSAGES;
  },
};

function isRouteDictionary(
  locale: NonDefaultLocale
): locale is keyof typeof routeDictionaries {
  return Object.hasOwn(routeDictionaries, locale);
}

/** Returns the dictionary if it can be used now, without waiting. */
export function getLocaleDictionary(
  locale: NonDefaultLocale
): LocaleDictionary | undefined {
  return isRouteDictionary(locale)
    ? routeDictionaries[locale]
    : preferenceDictionaries[locale];
}

/** Resolves with the dictionary once it can be used. */
export function loadLocaleDictionary(
  locale: NonDefaultLocale
): Promise<LocaleDictionary> {
  const dictionary = getLocaleDictionary(locale);
  if (!dictionary) {
    return Promise.reject(
      new Error("Browser locale requested during server rendering")
    );
  }
  return Promise.resolve(dictionary);
}

/**
 * Returns a load to wait for before hydrating, or `null`. All route
 * dictionaries are available synchronously.
 */
export function getPendingRouteLocaleLoad(): Promise<unknown> | null {
  return null;
}
