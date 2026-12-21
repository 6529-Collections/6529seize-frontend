import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/lv-LV.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/lv-LV.json";
import pageShareMessages from "@/i18n/catalogs/page-share/lv-LV.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/lv-LV.json") as LocaleDictionary;

export const LV_LV_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
