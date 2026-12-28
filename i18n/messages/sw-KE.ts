import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/sw-KE.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/sw-KE.json";
import pageShareMessages from "@/i18n/catalogs/page-share/sw-KE.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/sw-KE.json") as LocaleDictionary;

export const SW_KE_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
