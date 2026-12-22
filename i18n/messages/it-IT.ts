import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/it-IT.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/it-IT.json";
import pageShareMessages from "@/i18n/catalogs/page-share/it-IT.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/it-IT.json") as LocaleDictionary;

export const IT_IT_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
