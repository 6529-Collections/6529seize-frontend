import { registerSourceMessages } from "@/i18n/messageRegistry";
import alexandriaMessages from "@/i18n/messages/museumCatalogue.alexandria.en-US.json";
import aboutMessages from "@/i18n/messages/museumCatalogue.about.en-US.json";
import artistsMessages from "@/i18n/messages/museumCatalogue.artists.en-US.json";
import decisionsMessages from "@/i18n/messages/museumCatalogue.decisions.en-US.json";
import faqMessages from "@/i18n/messages/museumCatalogue.faq.en-US.json";
import homeMessages from "@/i18n/messages/museumCatalogue.home.en-US.json";
import shellMessages from "@/i18n/messages/museumCatalogue.shell.en-US.json";
import worksMessages from "@/i18n/messages/museumCatalogue.works.en-US.json";

/**
 * en-US copy for the 6529 Network Museum under `/museum/network`, computed
 * from the 6529 Provenance registry. One file per area so the areas can be
 * edited apart: shell (navigation, footer, shared blocks), home, works
 * (Collection, Work, Series), artists (Artists, Organizations, Acquisitions),
 * decisions (Decisions, Policies, Essays, About texts), about (the About
 * page) and faq (the Questions page). Import this module from every module
 * that uses these keys in a browser.
 */
export const MUSEUM_CATALOGUE_MESSAGES = registerSourceMessages({
  ...shellMessages,
  ...homeMessages,
  ...worksMessages,
  ...artistsMessages,
  ...decisionsMessages,
  ...alexandriaMessages,
  ...aboutMessages,
  ...faqMessages,
});
