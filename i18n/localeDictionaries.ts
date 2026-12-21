import type { DEFAULT_LOCALE, MessageLocale } from "@/i18n/locales";
import type * as AfZADictionary from "@/i18n/messages/af-ZA";
import type * as AzLatnAZDictionary from "@/i18n/messages/az-Latn-AZ";
import type * as BnBDDictionary from "@/i18n/messages/bn-BD";
import type * as BsLatnBADictionary from "@/i18n/messages/bs-Latn-BA";
import type * as CaESDictionary from "@/i18n/messages/ca-ES";
import type * as CsCZDictionary from "@/i18n/messages/cs-CZ";
import type * as DaDKDictionary from "@/i18n/messages/da-DK";
import type * as DeDEDictionary from "@/i18n/messages/de-DE";
import type * as ElGRDictionary from "@/i18n/messages/el-GR";
import type * as EnGBDictionary from "@/i18n/messages/en-GB";
import type * as EsESDictionary from "@/i18n/messages/es-ES";
import type * as FrFRDictionary from "@/i18n/messages/fr-FR";
import type * as GlESDictionary from "@/i18n/messages/gl-ES";
import type * as HiINDictionary from "@/i18n/messages/hi-IN";
import type * as JaJPDictionary from "@/i18n/messages/ja-JP";
import type * as KaGEDictionary from "@/i18n/messages/ka-GE";
import type * as KkCyrlKZDictionary from "@/i18n/messages/kk-Cyrl-KZ";
import type * as KoKRDictionary from "@/i18n/messages/ko-KR";
import type * as LvLVDictionary from "@/i18n/messages/lv-LV";
import type * as MkMKDictionary from "@/i18n/messages/mk-MK";
import type * as MlINDictionary from "@/i18n/messages/ml-IN";
import type * as MrINDictionary from "@/i18n/messages/mr-IN";
import type * as MsMYDictionary from "@/i18n/messages/ms-MY";
import type * as OrINDictionary from "@/i18n/messages/or-IN";
import type * as PaGuruINDictionary from "@/i18n/messages/pa-Guru-IN";
import type * as PtBRDictionary from "@/i18n/messages/pt-BR";
import type * as RoRODictionary from "@/i18n/messages/ro-RO";
import type * as RuRUDictionary from "@/i18n/messages/ru-RU";
import type * as SiLKDictionary from "@/i18n/messages/si-LK";
import type * as SkSKDictionary from "@/i18n/messages/sk-SK";
import type * as TeINDictionary from "@/i18n/messages/te-IN";
import type * as TrTRDictionary from "@/i18n/messages/tr-TR";
import type * as UzLatnUZDictionary from "@/i18n/messages/uz-Latn-UZ";
import type * as ZhHansDictionary from "@/i18n/messages/zh-Hans";
import type * as ZhHantDictionary from "@/i18n/messages/zh-Hant";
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
  get "pt-BR"() {
    return (require("@/i18n/messages/pt-BR") as typeof PtBRDictionary)
      .PT_BR_MESSAGES;
  },
  get "ja-JP"() {
    return (require("@/i18n/messages/ja-JP") as typeof JaJPDictionary)
      .JA_JP_MESSAGES;
  },
  get "zh-Hans"() {
    return (require("@/i18n/messages/zh-Hans") as typeof ZhHansDictionary)
      .ZH_HANS_MESSAGES;
  },
  get "zh-Hant"() {
    return (require("@/i18n/messages/zh-Hant") as typeof ZhHantDictionary)
      .ZH_HANT_MESSAGES;
  },
  get "ko-KR"() {
    return (require("@/i18n/messages/ko-KR") as typeof KoKRDictionary)
      .KO_KR_MESSAGES;
  },
  get "tr-TR"() {
    return (require("@/i18n/messages/tr-TR") as typeof TrTRDictionary)
      .TR_TR_MESSAGES;
  },
  get "ru-RU"() {
    return (require("@/i18n/messages/ru-RU") as typeof RuRUDictionary)
      .RU_RU_MESSAGES;
  },
  get "af-ZA"() {
    return (require("@/i18n/messages/af-ZA") as typeof AfZADictionary)
      .AF_ZA_MESSAGES;
  },
  get "az-Latn-AZ"() {
    return (require("@/i18n/messages/az-Latn-AZ") as typeof AzLatnAZDictionary)
      .AZ_LATN_AZ_MESSAGES;
  },
  get "bn-BD"() {
    return (require("@/i18n/messages/bn-BD") as typeof BnBDDictionary)
      .BN_BD_MESSAGES;
  },
  get "bs-Latn-BA"() {
    return (require("@/i18n/messages/bs-Latn-BA") as typeof BsLatnBADictionary)
      .BS_LATN_BA_MESSAGES;
  },
  get "ca-ES"() {
    return (require("@/i18n/messages/ca-ES") as typeof CaESDictionary)
      .CA_ES_MESSAGES;
  },
  get "cs-CZ"() {
    return (require("@/i18n/messages/cs-CZ") as typeof CsCZDictionary)
      .CS_CZ_MESSAGES;
  },
  get "da-DK"() {
    return (require("@/i18n/messages/da-DK") as typeof DaDKDictionary)
      .DA_DK_MESSAGES;
  },
  get "el-GR"() {
    return (require("@/i18n/messages/el-GR") as typeof ElGRDictionary)
      .EL_GR_MESSAGES;
  },
  get "gl-ES"() {
    return (require("@/i18n/messages/gl-ES") as typeof GlESDictionary)
      .GL_ES_MESSAGES;
  },
  get "hi-IN"() {
    return (require("@/i18n/messages/hi-IN") as typeof HiINDictionary)
      .HI_IN_MESSAGES;
  },
  get "ka-GE"() {
    return (require("@/i18n/messages/ka-GE") as typeof KaGEDictionary)
      .KA_GE_MESSAGES;
  },
  get "kk-Cyrl-KZ"() {
    return (require("@/i18n/messages/kk-Cyrl-KZ") as typeof KkCyrlKZDictionary)
      .KK_CYRL_KZ_MESSAGES;
  },
  get "lv-LV"() {
    return (require("@/i18n/messages/lv-LV") as typeof LvLVDictionary)
      .LV_LV_MESSAGES;
  },
  get "mk-MK"() {
    return (require("@/i18n/messages/mk-MK") as typeof MkMKDictionary)
      .MK_MK_MESSAGES;
  },
  get "ml-IN"() {
    return (require("@/i18n/messages/ml-IN") as typeof MlINDictionary)
      .ML_IN_MESSAGES;
  },
  get "mr-IN"() {
    return (require("@/i18n/messages/mr-IN") as typeof MrINDictionary)
      .MR_IN_MESSAGES;
  },
  get "ms-MY"() {
    return (require("@/i18n/messages/ms-MY") as typeof MsMYDictionary)
      .MS_MY_MESSAGES;
  },
  get "or-IN"() {
    return (require("@/i18n/messages/or-IN") as typeof OrINDictionary)
      .OR_IN_MESSAGES;
  },
  get "pa-Guru-IN"() {
    return (require("@/i18n/messages/pa-Guru-IN") as typeof PaGuruINDictionary)
      .PA_GURU_IN_MESSAGES;
  },
  get "ro-RO"() {
    return (require("@/i18n/messages/ro-RO") as typeof RoRODictionary)
      .RO_RO_MESSAGES;
  },
  get "si-LK"() {
    return (require("@/i18n/messages/si-LK") as typeof SiLKDictionary)
      .SI_LK_MESSAGES;
  },
  get "sk-SK"() {
    return (require("@/i18n/messages/sk-SK") as typeof SkSKDictionary)
      .SK_SK_MESSAGES;
  },
  get "te-IN"() {
    return (require("@/i18n/messages/te-IN") as typeof TeINDictionary)
      .TE_IN_MESSAGES;
  },
  get "uz-Latn-UZ"() {
    return (require("@/i18n/messages/uz-Latn-UZ") as typeof UzLatnUZDictionary)
      .UZ_LATN_UZ_MESSAGES;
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
