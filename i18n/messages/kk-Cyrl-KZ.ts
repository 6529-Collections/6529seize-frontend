import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/kk-Cyrl-KZ.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/kk-Cyrl-KZ.json";
import pageShareMessages from "@/i18n/catalogs/page-share/kk-Cyrl-KZ.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/kk-Cyrl-KZ.json") as LocaleDictionary;

export const KK_CYRL_KZ_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
