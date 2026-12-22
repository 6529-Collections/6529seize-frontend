import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/lo-LA.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/lo-LA.json";
import pageShareMessages from "@/i18n/catalogs/page-share/lo-LA.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/lo-LA.json") as LocaleDictionary;

export const LO_LA_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
