import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/pl-PL.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/pl-PL.json";
import pageShareMessages from "@/i18n/catalogs/page-share/pl-PL.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/pl-PL.json") as LocaleDictionary;

export const PL_PL_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
