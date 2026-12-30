import {
  DEFAULT_LOCALE,
  getBrowserLocale,
  normalizeLocale,
  type MessageLocale,
} from "@/i18n/locales";
import type {
  LocaleDictionary,
  NonDefaultLocale,
} from "@/i18n/localeDictionaries";

// Turbopack browser bundles resolve `@/i18n/localeDictionaries` to this file
// (see `turbopack.resolveAlias` in config/nextConfig.ts). Each non-default
// dictionary is a separate chunk loaded on first use; until it arrives, `t()`
// falls back to en-US copy. The exports mirror `./localeDictionaries.ts`.

const ROUTE_LOCALE_PARAM = "locale";

const LOCALE_DICTIONARY_LOADERS: Record<
  NonDefaultLocale,
  () => Promise<LocaleDictionary>
> = {
  "en-GB": () =>
    import("@/i18n/messages/en-GB").then((module) => module.EN_GB_MESSAGES),
  "fr-FR": () =>
    import("@/i18n/messages/fr-FR").then((module) => module.FR_FR_MESSAGES),
  "es-ES": () =>
    import("@/i18n/messages/es-ES").then((module) => module.ES_ES_MESSAGES),
  "de-DE": () =>
    import("@/i18n/messages/de-DE").then((module) => module.DE_DE_MESSAGES),
  "pt-BR": () =>
    import("@/i18n/messages/pt-BR").then((module) => module.PT_BR_MESSAGES),
  "ja-JP": () =>
    import("@/i18n/messages/ja-JP").then((module) => module.JA_JP_MESSAGES),
  "zh-Hans": () =>
    import("@/i18n/messages/zh-Hans").then((module) => module.ZH_HANS_MESSAGES),
  "zh-Hant": () =>
    import("@/i18n/messages/zh-Hant").then((module) => module.ZH_HANT_MESSAGES),
  "ko-KR": () =>
    import("@/i18n/messages/ko-KR").then((module) => module.KO_KR_MESSAGES),
  "tr-TR": () =>
    import("@/i18n/messages/tr-TR").then((module) => module.TR_TR_MESSAGES),
  "ru-RU": () =>
    import("@/i18n/messages/ru-RU").then((module) => module.RU_RU_MESSAGES),
  "af-ZA": () =>
    import("@/i18n/messages/af-ZA").then((module) => module.AF_ZA_MESSAGES),
  "az-Latn-AZ": () =>
    import("@/i18n/messages/az-Latn-AZ").then(
      (module) => module.AZ_LATN_AZ_MESSAGES
    ),
  "bn-BD": () =>
    import("@/i18n/messages/bn-BD").then((module) => module.BN_BD_MESSAGES),
  "bs-Latn-BA": () =>
    import("@/i18n/messages/bs-Latn-BA").then(
      (module) => module.BS_LATN_BA_MESSAGES
    ),
  "ca-ES": () =>
    import("@/i18n/messages/ca-ES").then((module) => module.CA_ES_MESSAGES),
  "cs-CZ": () =>
    import("@/i18n/messages/cs-CZ").then((module) => module.CS_CZ_MESSAGES),
  "da-DK": () =>
    import("@/i18n/messages/da-DK").then((module) => module.DA_DK_MESSAGES),
  "el-GR": () =>
    import("@/i18n/messages/el-GR").then((module) => module.EL_GR_MESSAGES),
  "gl-ES": () =>
    import("@/i18n/messages/gl-ES").then((module) => module.GL_ES_MESSAGES),
  "eu-ES": () =>
    import("@/i18n/messages/eu-ES").then((module) => module.EU_ES_MESSAGES),
  "lt-LT": () =>
    import("@/i18n/messages/lt-LT").then((module) => module.LT_LT_MESSAGES),
  "hi-IN": () =>
    import("@/i18n/messages/hi-IN").then((module) => module.HI_IN_MESSAGES),
  "ka-GE": () =>
    import("@/i18n/messages/ka-GE").then((module) => module.KA_GE_MESSAGES),
  "kk-Cyrl-KZ": () =>
    import("@/i18n/messages/kk-Cyrl-KZ").then(
      (module) => module.KK_CYRL_KZ_MESSAGES
    ),
  "lv-LV": () =>
    import("@/i18n/messages/lv-LV").then((module) => module.LV_LV_MESSAGES),
  "mk-MK": () =>
    import("@/i18n/messages/mk-MK").then((module) => module.MK_MK_MESSAGES),
  "ml-IN": () =>
    import("@/i18n/messages/ml-IN").then((module) => module.ML_IN_MESSAGES),
  "mr-IN": () =>
    import("@/i18n/messages/mr-IN").then((module) => module.MR_IN_MESSAGES),
  "ms-MY": () =>
    import("@/i18n/messages/ms-MY").then((module) => module.MS_MY_MESSAGES),
  "or-IN": () =>
    import("@/i18n/messages/or-IN").then((module) => module.OR_IN_MESSAGES),
  "pa-Guru-IN": () =>
    import("@/i18n/messages/pa-Guru-IN").then(
      (module) => module.PA_GURU_IN_MESSAGES
    ),
  "ro-RO": () =>
    import("@/i18n/messages/ro-RO").then((module) => module.RO_RO_MESSAGES),
  "si-LK": () =>
    import("@/i18n/messages/si-LK").then((module) => module.SI_LK_MESSAGES),
  "sk-SK": () =>
    import("@/i18n/messages/sk-SK").then((module) => module.SK_SK_MESSAGES),
  "te-IN": () =>
    import("@/i18n/messages/te-IN").then((module) => module.TE_IN_MESSAGES),
  "uz-Latn-UZ": () =>
    import("@/i18n/messages/uz-Latn-UZ").then(
      (module) => module.UZ_LATN_UZ_MESSAGES
    ),
  "bg-BG": () =>
    import("@/i18n/messages/bg-BG").then((module) => module.BG_BG_MESSAGES),
  "fi-FI": () =>
    import("@/i18n/messages/fi-FI").then((module) => module.FI_FI_MESSAGES),
  "hu-HU": () =>
    import("@/i18n/messages/hu-HU").then((module) => module.HU_HU_MESSAGES),
  "hy-AM": () =>
    import("@/i18n/messages/hy-AM").then((module) => module.HY_AM_MESSAGES),
  "id-ID": () =>
    import("@/i18n/messages/id-ID").then((module) => module.ID_ID_MESSAGES),
  "it-IT": () =>
    import("@/i18n/messages/it-IT").then((module) => module.IT_IT_MESSAGES),
  "nl-NL": () =>
    import("@/i18n/messages/nl-NL").then((module) => module.NL_NL_MESSAGES),
  "pl-PL": () =>
    import("@/i18n/messages/pl-PL").then((module) => module.PL_PL_MESSAGES),
  "sr-Cyrl-RS": () =>
    import("@/i18n/messages/sr-Cyrl-RS").then(
      (module) => module.SR_CYRL_RS_MESSAGES
    ),
  "sv-SE": () =>
    import("@/i18n/messages/sv-SE").then((module) => module.SV_SE_MESSAGES),
  "sw-KE": () =>
    import("@/i18n/messages/sw-KE").then((module) => module.SW_KE_MESSAGES),
  "th-TH": () =>
    import("@/i18n/messages/th-TH").then((module) => module.TH_TH_MESSAGES),
  "uk-UA": () =>
    import("@/i18n/messages/uk-UA").then((module) => module.UK_UA_MESSAGES),
  "vi-VN": () =>
    import("@/i18n/messages/vi-VN").then((module) => module.VI_VN_MESSAGES),
  "as-IN": () =>
    import("@/i18n/messages/as-IN").then((module) => module.AS_IN_MESSAGES),
  "cy-GB": () =>
    import("@/i18n/messages/cy-GB").then((module) => module.CY_GB_MESSAGES),
  "et-EE": () =>
    import("@/i18n/messages/et-EE").then((module) => module.ET_EE_MESSAGES),
  "fil-PH": () =>
    import("@/i18n/messages/fil-PH").then((module) => module.FIL_PH_MESSAGES),
  "gu-IN": () =>
    import("@/i18n/messages/gu-IN").then((module) => module.GU_IN_MESSAGES),
  "hr-HR": () =>
    import("@/i18n/messages/hr-HR").then((module) => module.HR_HR_MESSAGES),
  "is-IS": () =>
    import("@/i18n/messages/is-IS").then((module) => module.IS_IS_MESSAGES),
  "jv-ID": () =>
    import("@/i18n/messages/jv-ID").then((module) => module.JV_ID_MESSAGES),
  "kn-IN": () =>
    import("@/i18n/messages/kn-IN").then((module) => module.KN_IN_MESSAGES),
  "ky-KG": () =>
    import("@/i18n/messages/ky-KG").then((module) => module.KY_KG_MESSAGES),
  "lo-LA": () =>
    import("@/i18n/messages/lo-LA").then((module) => module.LO_LA_MESSAGES),
  "mn-Cyrl-MN": () =>
    import("@/i18n/messages/mn-Cyrl-MN").then(
      (module) => module.MN_CYRL_MN_MESSAGES
    ),
  "mt-MT": () =>
    import("@/i18n/messages/mt-MT").then((module) => module.MT_MT_MESSAGES),
  "my-MM": () =>
    import("@/i18n/messages/my-MM").then((module) => module.MY_MM_MESSAGES),
  "nb-NO": () =>
    import("@/i18n/messages/nb-NO").then((module) => module.NB_NO_MESSAGES),
  "ne-NP": () =>
    import("@/i18n/messages/ne-NP").then((module) => module.NE_NP_MESSAGES),
  "sl-SI": () =>
    import("@/i18n/messages/sl-SI").then((module) => module.SL_SI_MESSAGES),
  "sq-AL": () =>
    import("@/i18n/messages/sq-AL").then((module) => module.SQ_AL_MESSAGES),
  "ta-IN": () =>
    import("@/i18n/messages/ta-IN").then((module) => module.TA_IN_MESSAGES),
  "zu-ZA": () =>
    import("@/i18n/messages/zu-ZA").then((module) => module.ZU_ZA_MESSAGES),
  "fa-IR": () =>
    import("@/i18n/messages/fa-IR").then((module) => module.FA_IR_MESSAGES),
  ar: () => import("@/i18n/messages/ar").then((module) => module.AR_MESSAGES),
  "he-IL": () =>
    import("@/i18n/messages/he-IL").then((module) => module.HE_IL_MESSAGES),
  "ur-PK": () =>
    import("@/i18n/messages/ur-PK").then((module) => module.UR_PK_MESSAGES),
};

const loadedDictionaries = new Map<NonDefaultLocale, LocaleDictionary>();
const pendingLoads = new Map<NonDefaultLocale, Promise<LocaleDictionary>>();

function isNonDefaultLocale(locale: MessageLocale): locale is NonDefaultLocale {
  return locale !== DEFAULT_LOCALE;
}

export function getLocaleDictionary(
  locale: NonDefaultLocale
): LocaleDictionary | undefined {
  return loadedDictionaries.get(locale);
}

export function loadLocaleDictionary(
  locale: NonDefaultLocale
): Promise<LocaleDictionary> {
  const pendingLoad = pendingLoads.get(locale);
  if (pendingLoad) {
    return pendingLoad;
  }

  const load = LOCALE_DICTIONARY_LOADERS[locale]().then((dictionary) => {
    loadedDictionaries.set(locale, dictionary);
    return dictionary;
  });
  pendingLoads.set(locale, load);
  // Drop a failed load so a later caller asks again. In a production
  // Turbopack bundle a chunk that failed usually keeps failing until the page
  // reloads; copy stays in en-US meanwhile.
  load.catch(() => {
    pendingLoads.delete(locale);
  });
  return load;
}

function startLoad(locale: MessageLocale): Promise<unknown> | null {
  return isNonDefaultLocale(locale)
    ? loadLocaleDictionary(locale).catch(() => undefined)
    : null;
}

// Start both requests while the page's scripts evaluate, before hydration.
// `?locale=` pages were server-rendered in that locale and hydrate once it
// arrives. The saved choice or browser locale applies after hydration.
// Some browser contexts (workers, prerender) have no location.
const pageLocation = (globalThis as { location?: Location }).location;
const routeLocale = normalizeLocale(
  pageLocation === undefined
    ? null
    : new URLSearchParams(pageLocation.search).get(ROUTE_LOCALE_PARAM)
);
// Settles whether the dictionary loads or its chunk fails. After a failure
// the page hydrates with en-US copy and React re-renders over the server
// markup; holding hydration longer would not help.
let routeLocaleLoadSettled = false;
const routeLocaleLoad =
  startLoad(routeLocale)?.finally(() => {
    routeLocaleLoadSettled = true;
  }) ?? null;
void startLoad(getBrowserLocale());

export function getPendingRouteLocaleLoad(): Promise<unknown> | null {
  if (
    !isNonDefaultLocale(routeLocale) ||
    routeLocaleLoadSettled ||
    loadedDictionaries.has(routeLocale)
  ) {
    return null;
  }
  return routeLocaleLoad;
}
