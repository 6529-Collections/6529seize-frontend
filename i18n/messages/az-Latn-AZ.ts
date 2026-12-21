import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/az-Latn-AZ.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/az-Latn-AZ.json";
import pageShareMessages from "@/i18n/catalogs/page-share/az-Latn-AZ.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/az-Latn-AZ.json") as LocaleDictionary;

export const AZ_LATN_AZ_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
