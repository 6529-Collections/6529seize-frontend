import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/fi-FI.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/fi-FI.json";
import pageShareMessages from "@/i18n/catalogs/page-share/fi-FI.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/fi-FI.json") as LocaleDictionary;

export const FI_FI_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
