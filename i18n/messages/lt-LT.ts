import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/lt-LT.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/lt-LT.json";
import pageShareMessages from "@/i18n/catalogs/page-share/lt-LT.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/lt-LT.json") as LocaleDictionary;

export const LT_LT_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
