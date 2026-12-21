import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/bs-Latn-BA.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/bs-Latn-BA.json";
import pageShareMessages from "@/i18n/catalogs/page-share/bs-Latn-BA.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/bs-Latn-BA.json") as LocaleDictionary;

export const BS_LATN_BA_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
