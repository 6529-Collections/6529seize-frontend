import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/fil-PH.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/fil-PH.json";
import pageShareMessages from "@/i18n/catalogs/page-share/fil-PH.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/fil-PH.json") as LocaleDictionary;

export const FIL_PH_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
