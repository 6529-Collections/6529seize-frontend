import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/id-ID.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/id-ID.json";
import pageShareMessages from "@/i18n/catalogs/page-share/id-ID.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/id-ID.json") as LocaleDictionary;

export const ID_ID_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
