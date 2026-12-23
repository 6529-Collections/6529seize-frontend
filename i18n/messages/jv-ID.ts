import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/jv-ID.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/jv-ID.json";
import pageShareMessages from "@/i18n/catalogs/page-share/jv-ID.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/jv-ID.json") as LocaleDictionary;

export const JV_ID_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
