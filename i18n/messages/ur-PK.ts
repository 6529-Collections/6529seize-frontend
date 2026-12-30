import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/ur-PK.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/ur-PK.json";
import pageShareMessages from "@/i18n/catalogs/page-share/ur-PK.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/ur-PK.json") as LocaleDictionary;

export const UR_PK_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
