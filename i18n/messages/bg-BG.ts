import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/bg-BG.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/bg-BG.json";
import pageShareMessages from "@/i18n/catalogs/page-share/bg-BG.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/bg-BG.json") as LocaleDictionary;

export const BG_BG_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
