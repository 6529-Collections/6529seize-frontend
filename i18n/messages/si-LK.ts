import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/si-LK.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/si-LK.json";
import pageShareMessages from "@/i18n/catalogs/page-share/si-LK.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/si-LK.json") as LocaleDictionary;

export const SI_LK_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
