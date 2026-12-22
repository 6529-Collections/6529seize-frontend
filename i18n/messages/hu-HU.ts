import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/hu-HU.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/hu-HU.json";
import pageShareMessages from "@/i18n/catalogs/page-share/hu-HU.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/hu-HU.json") as LocaleDictionary;

export const HU_HU_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
