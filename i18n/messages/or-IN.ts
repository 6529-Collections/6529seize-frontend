import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/or-IN.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/or-IN.json";
import pageShareMessages from "@/i18n/catalogs/page-share/or-IN.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/or-IN.json") as LocaleDictionary;

export const OR_IN_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
