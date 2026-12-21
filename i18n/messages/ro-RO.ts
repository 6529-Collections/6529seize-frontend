import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/ro-RO.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/ro-RO.json";
import pageShareMessages from "@/i18n/catalogs/page-share/ro-RO.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/ro-RO.json") as LocaleDictionary;

export const RO_RO_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
