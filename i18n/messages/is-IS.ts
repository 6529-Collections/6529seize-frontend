import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/is-IS.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/is-IS.json";
import pageShareMessages from "@/i18n/catalogs/page-share/is-IS.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/is-IS.json") as LocaleDictionary;

export const IS_IS_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
