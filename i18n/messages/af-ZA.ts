import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/af-ZA.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/af-ZA.json";
import pageShareMessages from "@/i18n/catalogs/page-share/af-ZA.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/af-ZA.json") as LocaleDictionary;

export const AF_ZA_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
