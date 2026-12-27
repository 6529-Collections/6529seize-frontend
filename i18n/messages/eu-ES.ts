import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/eu-ES.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/eu-ES.json";
import pageShareMessages from "@/i18n/catalogs/page-share/eu-ES.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/eu-ES.json") as LocaleDictionary;

export const EU_ES_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
