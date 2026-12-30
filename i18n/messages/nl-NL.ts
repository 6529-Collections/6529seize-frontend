import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/nl-NL.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/nl-NL.json";
import pageShareMessages from "@/i18n/catalogs/page-share/nl-NL.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/nl-NL.json") as LocaleDictionary;

export const NL_NL_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
