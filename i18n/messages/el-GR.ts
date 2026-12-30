import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/el-GR.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/el-GR.json";
import pageShareMessages from "@/i18n/catalogs/page-share/el-GR.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/el-GR.json") as LocaleDictionary;

export const EL_GR_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
