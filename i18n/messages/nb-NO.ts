import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/nb-NO.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/nb-NO.json";
import pageShareMessages from "@/i18n/catalogs/page-share/nb-NO.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/nb-NO.json") as LocaleDictionary;

export const NB_NO_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
