import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/da-DK.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/da-DK.json";
import pageShareMessages from "@/i18n/catalogs/page-share/da-DK.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/da-DK.json") as LocaleDictionary;

export const DA_DK_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
