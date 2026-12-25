import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/as-IN.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/as-IN.json";
import pageShareMessages from "@/i18n/catalogs/page-share/as-IN.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/as-IN.json") as LocaleDictionary;

export const AS_IN_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
