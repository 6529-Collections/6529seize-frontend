import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/ka-GE.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/ka-GE.json";
import pageShareMessages from "@/i18n/catalogs/page-share/ka-GE.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/ka-GE.json") as LocaleDictionary;

export const KA_GE_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
