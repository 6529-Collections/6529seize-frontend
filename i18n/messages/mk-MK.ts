import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/mk-MK.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/mk-MK.json";
import pageShareMessages from "@/i18n/catalogs/page-share/mk-MK.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/mk-MK.json") as LocaleDictionary;

export const MK_MK_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
