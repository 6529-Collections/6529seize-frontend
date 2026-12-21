import type { DEFAULT_LOCALE, MessageLocale } from "@/i18n/locales";
import type { MessageKey } from "@/i18n/messages/en-US.complete";

// Dictionaries for every locale except the en-US default, which
// `@/i18n/messages` always bundles. Server rendering, SSR of client
// components, Jest and webpack builds use this module, so each dictionary is
// available synchronously. Turbopack browser bundles resolve
// `./localeDictionaries.browser.ts` instead (see `turbopack.resolveAlias` in
// config/nextConfig.ts) and load each dictionary only when it is needed.
// Import this module only as `@/i18n/localeDictionaries` so the alias applies.

export type NonDefaultLocale = Exclude<MessageLocale, typeof DEFAULT_LOCALE>;
export type LocaleDictionary = Partial<Record<MessageKey, string>>;

// Resolve only the requested dictionary. The module cache keeps repeated
// lookups synchronous without parsing every language for each server entry.
const LOCALE_DICTIONARIES: Record<NonDefaultLocale, LocaleDictionary> = {
  get "en-GB"() {
    return (
      require("@/i18n/messages/en-GB") as typeof import("@/i18n/messages/en-GB")
    ).EN_GB_MESSAGES;
  },
  get "fr-FR"() {
    return (
      require("@/i18n/messages/fr-FR") as typeof import("@/i18n/messages/fr-FR")
    ).FR_FR_MESSAGES;
  },
  get "es-ES"() {
    return (
      require("@/i18n/messages/es-ES") as typeof import("@/i18n/messages/es-ES")
    ).ES_ES_MESSAGES;
  },
  get "de-DE"() {
    return (
      require("@/i18n/messages/de-DE") as typeof import("@/i18n/messages/de-DE")
    ).DE_DE_MESSAGES;
  },
  get "pt-BR"() {
    return (
      require("@/i18n/messages/pt-BR") as typeof import("@/i18n/messages/pt-BR")
    ).PT_BR_MESSAGES;
  },
  get "ja-JP"() {
    return (
      require("@/i18n/messages/ja-JP") as typeof import("@/i18n/messages/ja-JP")
    ).JA_JP_MESSAGES;
  },
  get "zh-Hans"() {
    return (
      require("@/i18n/messages/zh-Hans") as typeof import("@/i18n/messages/zh-Hans")
    ).ZH_HANS_MESSAGES;
  },
  get "zh-Hant"() {
    return (
      require("@/i18n/messages/zh-Hant") as typeof import("@/i18n/messages/zh-Hant")
    ).ZH_HANT_MESSAGES;
  },
  get "ko-KR"() {
    return (
      require("@/i18n/messages/ko-KR") as typeof import("@/i18n/messages/ko-KR")
    ).KO_KR_MESSAGES;
  },
  get "tr-TR"() {
    return (
      require("@/i18n/messages/tr-TR") as typeof import("@/i18n/messages/tr-TR")
    ).TR_TR_MESSAGES;
  },
  get "ru-RU"() {
    return (
      require("@/i18n/messages/ru-RU") as typeof import("@/i18n/messages/ru-RU")
    ).RU_RU_MESSAGES;
  },
  get "af-ZA"() {
    return (
      require("@/i18n/messages/af-ZA") as typeof import("@/i18n/messages/af-ZA")
    ).AF_ZA_MESSAGES;
  },
  get "az-Latn-AZ"() {
    return (
      require("@/i18n/messages/az-Latn-AZ") as typeof import("@/i18n/messages/az-Latn-AZ")
    ).AZ_LATN_AZ_MESSAGES;
  },
  get "bn-BD"() {
    return (
      require("@/i18n/messages/bn-BD") as typeof import("@/i18n/messages/bn-BD")
    ).BN_BD_MESSAGES;
  },
  get "bs-Latn-BA"() {
    return (
      require("@/i18n/messages/bs-Latn-BA") as typeof import("@/i18n/messages/bs-Latn-BA")
    ).BS_LATN_BA_MESSAGES;
  },
  get "ca-ES"() {
    return (
      require("@/i18n/messages/ca-ES") as typeof import("@/i18n/messages/ca-ES")
    ).CA_ES_MESSAGES;
  },
  get "cs-CZ"() {
    return (
      require("@/i18n/messages/cs-CZ") as typeof import("@/i18n/messages/cs-CZ")
    ).CS_CZ_MESSAGES;
  },
  get "da-DK"() {
    return (
      require("@/i18n/messages/da-DK") as typeof import("@/i18n/messages/da-DK")
    ).DA_DK_MESSAGES;
  },
  get "el-GR"() {
    return (
      require("@/i18n/messages/el-GR") as typeof import("@/i18n/messages/el-GR")
    ).EL_GR_MESSAGES;
  },
  get "gl-ES"() {
    return (
      require("@/i18n/messages/gl-ES") as typeof import("@/i18n/messages/gl-ES")
    ).GL_ES_MESSAGES;
  },
  get "hi-IN"() {
    return (
      require("@/i18n/messages/hi-IN") as typeof import("@/i18n/messages/hi-IN")
    ).HI_IN_MESSAGES;
  },
  get "ka-GE"() {
    return (
      require("@/i18n/messages/ka-GE") as typeof import("@/i18n/messages/ka-GE")
    ).KA_GE_MESSAGES;
  },
  get "kk-Cyrl-KZ"() {
    return (
      require("@/i18n/messages/kk-Cyrl-KZ") as typeof import("@/i18n/messages/kk-Cyrl-KZ")
    ).KK_CYRL_KZ_MESSAGES;
  },
  get "lv-LV"() {
    return (
      require("@/i18n/messages/lv-LV") as typeof import("@/i18n/messages/lv-LV")
    ).LV_LV_MESSAGES;
  },
  get "mk-MK"() {
    return (
      require("@/i18n/messages/mk-MK") as typeof import("@/i18n/messages/mk-MK")
    ).MK_MK_MESSAGES;
  },
  get "ml-IN"() {
    return (
      require("@/i18n/messages/ml-IN") as typeof import("@/i18n/messages/ml-IN")
    ).ML_IN_MESSAGES;
  },
  get "mr-IN"() {
    return (
      require("@/i18n/messages/mr-IN") as typeof import("@/i18n/messages/mr-IN")
    ).MR_IN_MESSAGES;
  },
  get "ms-MY"() {
    return (
      require("@/i18n/messages/ms-MY") as typeof import("@/i18n/messages/ms-MY")
    ).MS_MY_MESSAGES;
  },
  get "or-IN"() {
    return (
      require("@/i18n/messages/or-IN") as typeof import("@/i18n/messages/or-IN")
    ).OR_IN_MESSAGES;
  },
  get "pa-Guru-IN"() {
    return (
      require("@/i18n/messages/pa-Guru-IN") as typeof import("@/i18n/messages/pa-Guru-IN")
    ).PA_GURU_IN_MESSAGES;
  },
  get "ro-RO"() {
    return (
      require("@/i18n/messages/ro-RO") as typeof import("@/i18n/messages/ro-RO")
    ).RO_RO_MESSAGES;
  },
  get "si-LK"() {
    return (
      require("@/i18n/messages/si-LK") as typeof import("@/i18n/messages/si-LK")
    ).SI_LK_MESSAGES;
  },
  get "sk-SK"() {
    return (
      require("@/i18n/messages/sk-SK") as typeof import("@/i18n/messages/sk-SK")
    ).SK_SK_MESSAGES;
  },
  get "te-IN"() {
    return (
      require("@/i18n/messages/te-IN") as typeof import("@/i18n/messages/te-IN")
    ).TE_IN_MESSAGES;
  },
  get "uz-Latn-UZ"() {
    return (
      require("@/i18n/messages/uz-Latn-UZ") as typeof import("@/i18n/messages/uz-Latn-UZ")
    ).UZ_LATN_UZ_MESSAGES;
  },
};

/** Returns the dictionary if it can be used now, without waiting. */
export function getLocaleDictionary(
  locale: NonDefaultLocale
): LocaleDictionary | undefined {
  return LOCALE_DICTIONARIES[locale];
}

/** Resolves with the dictionary once it can be used. */
export function loadLocaleDictionary(
  locale: NonDefaultLocale
): Promise<LocaleDictionary> {
  return Promise.resolve(LOCALE_DICTIONARIES[locale]);
}

/**
 * Returns a load to wait for before hydrating, or `null`. Every dictionary is
 * already here, so nothing is ever pending.
 */
export function getPendingRouteLocaleLoad(): Promise<unknown> | null {
  return null;
}
