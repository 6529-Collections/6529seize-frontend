import type { LocaleDictionary } from "@/i18n/localeDictionaries";
import headerSearchMessages from "@/i18n/catalogs/header-search/sr-Cyrl-RS.json";
import artworkShareMessages from "@/i18n/catalogs/artwork-share/sr-Cyrl-RS.json";
import pageShareMessages from "@/i18n/catalogs/page-share/sr-Cyrl-RS.json";

// The pin check validates every key and value. Keep the large JSON out of
// the TypeScript program while retaining a static, per-language bundle edge.
const sitewideMessages =
  require("@/i18n/catalogs/sitewide/sr-Cyrl-RS.json") as LocaleDictionary;

export const SR_CYRL_RS_MESSAGES: LocaleDictionary = {
  ...sitewideMessages,
  ...headerSearchMessages,
  ...artworkShareMessages,
  ...pageShareMessages,
};
