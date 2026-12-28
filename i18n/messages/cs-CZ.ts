import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/cs-CZ.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/cs-CZ.json";
import pageShareMessages from "@/i18n/catalogs/page-share/cs-CZ.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/cs-CZ.json") as LocaleDictionary;

export const CS_CZ_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
