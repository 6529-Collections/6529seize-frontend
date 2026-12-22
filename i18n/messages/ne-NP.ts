import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/ne-NP.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/ne-NP.json";
import pageShareMessages from "@/i18n/catalogs/page-share/ne-NP.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/ne-NP.json") as LocaleDictionary;

export const NE_NP_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
