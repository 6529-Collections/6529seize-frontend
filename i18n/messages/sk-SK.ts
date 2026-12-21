import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/sk-SK.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/sk-SK.json";
import pageShareMessages from "@/i18n/catalogs/page-share/sk-SK.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/sk-SK.json") as LocaleDictionary;

export const SK_SK_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
