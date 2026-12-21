import type { DEFAULT_LOCALE, MessageLocale } from "@/i18n/locales";
import { AF_ZA_MESSAGES } from "@/i18n/messages/af-ZA";
import { AZ_LATN_AZ_MESSAGES } from "@/i18n/messages/az-Latn-AZ";
import { BN_BD_MESSAGES } from "@/i18n/messages/bn-BD";
import { BS_LATN_BA_MESSAGES } from "@/i18n/messages/bs-Latn-BA";
import { CA_ES_MESSAGES } from "@/i18n/messages/ca-ES";
import { CS_CZ_MESSAGES } from "@/i18n/messages/cs-CZ";
import { DA_DK_MESSAGES } from "@/i18n/messages/da-DK";
import { DE_DE_MESSAGES } from "@/i18n/messages/de-DE";
import { EL_GR_MESSAGES } from "@/i18n/messages/el-GR";
import { EN_GB_MESSAGES } from "@/i18n/messages/en-GB";
import { ES_ES_MESSAGES } from "@/i18n/messages/es-ES";
import { FR_FR_MESSAGES } from "@/i18n/messages/fr-FR";
import { GL_ES_MESSAGES } from "@/i18n/messages/gl-ES";
import { HI_IN_MESSAGES } from "@/i18n/messages/hi-IN";
import { JA_JP_MESSAGES } from "@/i18n/messages/ja-JP";
import { KA_GE_MESSAGES } from "@/i18n/messages/ka-GE";
import { KK_CYRL_KZ_MESSAGES } from "@/i18n/messages/kk-Cyrl-KZ";
import { KO_KR_MESSAGES } from "@/i18n/messages/ko-KR";
import { LV_LV_MESSAGES } from "@/i18n/messages/lv-LV";
import { MK_MK_MESSAGES } from "@/i18n/messages/mk-MK";
import { ML_IN_MESSAGES } from "@/i18n/messages/ml-IN";
import { MR_IN_MESSAGES } from "@/i18n/messages/mr-IN";
import { MS_MY_MESSAGES } from "@/i18n/messages/ms-MY";
import { OR_IN_MESSAGES } from "@/i18n/messages/or-IN";
import { PA_GURU_IN_MESSAGES } from "@/i18n/messages/pa-Guru-IN";
import { PT_BR_MESSAGES } from "@/i18n/messages/pt-BR";
import { RO_RO_MESSAGES } from "@/i18n/messages/ro-RO";
import { RU_RU_MESSAGES } from "@/i18n/messages/ru-RU";
import { SI_LK_MESSAGES } from "@/i18n/messages/si-LK";
import { SK_SK_MESSAGES } from "@/i18n/messages/sk-SK";
import { TE_IN_MESSAGES } from "@/i18n/messages/te-IN";
import { TR_TR_MESSAGES } from "@/i18n/messages/tr-TR";
import { UZ_LATN_UZ_MESSAGES } from "@/i18n/messages/uz-Latn-UZ";
import { ZH_HANS_MESSAGES } from "@/i18n/messages/zh-Hans";
import { ZH_HANT_MESSAGES } from "@/i18n/messages/zh-Hant";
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

const LOCALE_DICTIONARIES: Record<NonDefaultLocale, LocaleDictionary> = {
  "en-GB": EN_GB_MESSAGES,
  "fr-FR": FR_FR_MESSAGES,
  "es-ES": ES_ES_MESSAGES,
  "de-DE": DE_DE_MESSAGES,
  "pt-BR": PT_BR_MESSAGES,
  "ja-JP": JA_JP_MESSAGES,
  "zh-Hans": ZH_HANS_MESSAGES,
  "zh-Hant": ZH_HANT_MESSAGES,
  "ko-KR": KO_KR_MESSAGES,
  "tr-TR": TR_TR_MESSAGES,
  "ru-RU": RU_RU_MESSAGES,
  "af-ZA": AF_ZA_MESSAGES,
  "az-Latn-AZ": AZ_LATN_AZ_MESSAGES,
  "bn-BD": BN_BD_MESSAGES,
  "bs-Latn-BA": BS_LATN_BA_MESSAGES,
  "ca-ES": CA_ES_MESSAGES,
  "cs-CZ": CS_CZ_MESSAGES,
  "da-DK": DA_DK_MESSAGES,
  "el-GR": EL_GR_MESSAGES,
  "gl-ES": GL_ES_MESSAGES,
  "hi-IN": HI_IN_MESSAGES,
  "ka-GE": KA_GE_MESSAGES,
  "kk-Cyrl-KZ": KK_CYRL_KZ_MESSAGES,
  "lv-LV": LV_LV_MESSAGES,
  "mk-MK": MK_MK_MESSAGES,
  "ml-IN": ML_IN_MESSAGES,
  "mr-IN": MR_IN_MESSAGES,
  "ms-MY": MS_MY_MESSAGES,
  "or-IN": OR_IN_MESSAGES,
  "pa-Guru-IN": PA_GURU_IN_MESSAGES,
  "ro-RO": RO_RO_MESSAGES,
  "si-LK": SI_LK_MESSAGES,
  "sk-SK": SK_SK_MESSAGES,
  "te-IN": TE_IN_MESSAGES,
  "uz-Latn-UZ": UZ_LATN_UZ_MESSAGES,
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
