import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/mt-MT.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/mt-MT.json";
import pageShareMessages from "@/i18n/catalogs/page-share/mt-MT.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/mt-MT.json") as LocaleDictionary;

export const MT_MT_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
