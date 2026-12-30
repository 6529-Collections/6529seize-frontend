import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/sv-SE.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/sv-SE.json";
import pageShareMessages from "@/i18n/catalogs/page-share/sv-SE.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/sv-SE.json") as LocaleDictionary;

export const SV_SE_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
