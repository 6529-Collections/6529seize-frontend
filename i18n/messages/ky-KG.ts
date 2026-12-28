import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/ky-KG.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/ky-KG.json";
import pageShareMessages from "@/i18n/catalogs/page-share/ky-KG.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/ky-KG.json") as LocaleDictionary;

export const KY_KG_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
