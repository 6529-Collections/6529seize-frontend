import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/mn-Cyrl-MN.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/mn-Cyrl-MN.json";
import pageShareMessages from "@/i18n/catalogs/page-share/mn-Cyrl-MN.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/mn-Cyrl-MN.json") as LocaleDictionary;

export const MN_CYRL_MN_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
