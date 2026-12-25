import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/et-EE.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/et-EE.json";
import pageShareMessages from "@/i18n/catalogs/page-share/et-EE.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/et-EE.json") as LocaleDictionary;

export const ET_EE_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
