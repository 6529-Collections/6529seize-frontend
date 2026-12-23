import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/zu-ZA.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/zu-ZA.json";
import pageShareMessages from "@/i18n/catalogs/page-share/zu-ZA.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/zu-ZA.json") as LocaleDictionary;

export const ZU_ZA_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
