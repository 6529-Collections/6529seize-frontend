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
import type * as BgBGDictionary from "@/i18n/messages/bg-BG";
import type * as FiFIDictionary from "@/i18n/messages/fi-FI";
import type * as HuHUDictionary from "@/i18n/messages/hu-HU";
import type * as HyAMDictionary from "@/i18n/messages/hy-AM";
import type * as IdIDDictionary from "@/i18n/messages/id-ID";
import type * as ItITDictionary from "@/i18n/messages/it-IT";
import type * as NlNLDictionary from "@/i18n/messages/nl-NL";
import type * as PlPLDictionary from "@/i18n/messages/pl-PL";
import type * as SrCyrlRSDictionary from "@/i18n/messages/sr-Cyrl-RS";
import type * as SvSEDictionary from "@/i18n/messages/sv-SE";
import type * as SwKEDictionary from "@/i18n/messages/sw-KE";
import type * as ThTHDictionary from "@/i18n/messages/th-TH";
import type * as UkUADictionary from "@/i18n/messages/uk-UA";
import type * as ViVNDictionary from "@/i18n/messages/vi-VN";
import type * as AsINDictionary from "@/i18n/messages/as-IN";
import type * as CyGBDictionary from "@/i18n/messages/cy-GB";
import type * as EtEEDictionary from "@/i18n/messages/et-EE";
import type * as FilPHDictionary from "@/i18n/messages/fil-PH";
import type * as GuINDictionary from "@/i18n/messages/gu-IN";
import type * as HrHRDictionary from "@/i18n/messages/hr-HR";
import type * as IsISDictionary from "@/i18n/messages/is-IS";
import type * as JvIDDictionary from "@/i18n/messages/jv-ID";
import type * as KnINDictionary from "@/i18n/messages/kn-IN";
import type * as KyKGDictionary from "@/i18n/messages/ky-KG";
import type * as LoLADictionary from "@/i18n/messages/lo-LA";
import type * as MnCyrlMNDictionary from "@/i18n/messages/mn-Cyrl-MN";
import type * as MtMTDictionary from "@/i18n/messages/mt-MT";
import type * as MyMMDictionary from "@/i18n/messages/my-MM";
import type * as NbNODictionary from "@/i18n/messages/nb-NO";
import type * as NeNPDictionary from "@/i18n/messages/ne-NP";
import type * as SlSIDictionary from "@/i18n/messages/sl-SI";
import type * as SqALDictionary from "@/i18n/messages/sq-AL";
import type * as TaINDictionary from "@/i18n/messages/ta-IN";
import type * as ZuZADictionary from "@/i18n/messages/zu-ZA";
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
  get "bg-BG"() {
    return (require("@/i18n/messages/bg-BG") as typeof BgBGDictionary)
      .BG_BG_MESSAGES;
  },
  get "fi-FI"() {
    return (require("@/i18n/messages/fi-FI") as typeof FiFIDictionary)
      .FI_FI_MESSAGES;
  },
  get "hu-HU"() {
    return (require("@/i18n/messages/hu-HU") as typeof HuHUDictionary)
      .HU_HU_MESSAGES;
  },
  get "hy-AM"() {
    return (require("@/i18n/messages/hy-AM") as typeof HyAMDictionary)
      .HY_AM_MESSAGES;
  },
  get "id-ID"() {
    return (require("@/i18n/messages/id-ID") as typeof IdIDDictionary)
      .ID_ID_MESSAGES;
  },
  get "it-IT"() {
    return (require("@/i18n/messages/it-IT") as typeof ItITDictionary)
      .IT_IT_MESSAGES;
  },
  get "nl-NL"() {
    return (require("@/i18n/messages/nl-NL") as typeof NlNLDictionary)
      .NL_NL_MESSAGES;
  },
  get "pl-PL"() {
    return (require("@/i18n/messages/pl-PL") as typeof PlPLDictionary)
      .PL_PL_MESSAGES;
  },
  get "sr-Cyrl-RS"() {
    return (require("@/i18n/messages/sr-Cyrl-RS") as typeof SrCyrlRSDictionary)
      .SR_CYRL_RS_MESSAGES;
  },
  get "sv-SE"() {
    return (require("@/i18n/messages/sv-SE") as typeof SvSEDictionary)
      .SV_SE_MESSAGES;
  },
  get "sw-KE"() {
    return (require("@/i18n/messages/sw-KE") as typeof SwKEDictionary)
      .SW_KE_MESSAGES;
  },
  get "th-TH"() {
    return (require("@/i18n/messages/th-TH") as typeof ThTHDictionary)
      .TH_TH_MESSAGES;
  },
  get "uk-UA"() {
    return (require("@/i18n/messages/uk-UA") as typeof UkUADictionary)
      .UK_UA_MESSAGES;
  },
  get "vi-VN"() {
    return (require("@/i18n/messages/vi-VN") as typeof ViVNDictionary)
      .VI_VN_MESSAGES;
  },
  get "as-IN"() {
    return (require("@/i18n/messages/as-IN") as typeof AsINDictionary)
      .AS_IN_MESSAGES;
  },
  get "cy-GB"() {
    return (require("@/i18n/messages/cy-GB") as typeof CyGBDictionary)
      .CY_GB_MESSAGES;
  },
  get "et-EE"() {
    return (require("@/i18n/messages/et-EE") as typeof EtEEDictionary)
      .ET_EE_MESSAGES;
  },
  get "fil-PH"() {
    return (require("@/i18n/messages/fil-PH") as typeof FilPHDictionary)
      .FIL_PH_MESSAGES;
  },
  get "gu-IN"() {
    return (require("@/i18n/messages/gu-IN") as typeof GuINDictionary)
      .GU_IN_MESSAGES;
  },
  get "hr-HR"() {
    return (require("@/i18n/messages/hr-HR") as typeof HrHRDictionary)
      .HR_HR_MESSAGES;
  },
  get "is-IS"() {
    return (require("@/i18n/messages/is-IS") as typeof IsISDictionary)
      .IS_IS_MESSAGES;
  },
  get "jv-ID"() {
    return (require("@/i18n/messages/jv-ID") as typeof JvIDDictionary)
      .JV_ID_MESSAGES;
  },
  get "kn-IN"() {
    return (require("@/i18n/messages/kn-IN") as typeof KnINDictionary)
      .KN_IN_MESSAGES;
  },
  get "ky-KG"() {
    return (require("@/i18n/messages/ky-KG") as typeof KyKGDictionary)
      .KY_KG_MESSAGES;
  },
  get "lo-LA"() {
    return (require("@/i18n/messages/lo-LA") as typeof LoLADictionary)
      .LO_LA_MESSAGES;
  },
  get "mn-Cyrl-MN"() {
    return (require("@/i18n/messages/mn-Cyrl-MN") as typeof MnCyrlMNDictionary)
      .MN_CYRL_MN_MESSAGES;
  },
  get "mt-MT"() {
    return (require("@/i18n/messages/mt-MT") as typeof MtMTDictionary)
      .MT_MT_MESSAGES;
  },
  get "my-MM"() {
    return (require("@/i18n/messages/my-MM") as typeof MyMMDictionary)
      .MY_MM_MESSAGES;
  },
  get "nb-NO"() {
    return (require("@/i18n/messages/nb-NO") as typeof NbNODictionary)
      .NB_NO_MESSAGES;
  },
  get "ne-NP"() {
    return (require("@/i18n/messages/ne-NP") as typeof NeNPDictionary)
      .NE_NP_MESSAGES;
  },
  get "sl-SI"() {
    return (require("@/i18n/messages/sl-SI") as typeof SlSIDictionary)
      .SL_SI_MESSAGES;
  },
  get "sq-AL"() {
    return (require("@/i18n/messages/sq-AL") as typeof SqALDictionary)
      .SQ_AL_MESSAGES;
  },
  get "ta-IN"() {
    return (require("@/i18n/messages/ta-IN") as typeof TaINDictionary)
      .TA_IN_MESSAGES;
  },
  get "zu-ZA"() {
    return (require("@/i18n/messages/zu-ZA") as typeof ZuZADictionary)
      .ZU_ZA_MESSAGES;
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
