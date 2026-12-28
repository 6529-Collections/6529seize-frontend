import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/sq-AL.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/sq-AL.json";
import pageShareMessages from "@/i18n/catalogs/page-share/sq-AL.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/sq-AL.json") as LocaleDictionary;

export const SQ_AL_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
