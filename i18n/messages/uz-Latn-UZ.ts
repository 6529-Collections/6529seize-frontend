import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/uz-Latn-UZ.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/uz-Latn-UZ.json";
import pageShareMessages from "@/i18n/catalogs/page-share/uz-Latn-UZ.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/uz-Latn-UZ.json") as LocaleDictionary;

export const UZ_LATN_UZ_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
