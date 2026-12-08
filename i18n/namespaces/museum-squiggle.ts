import { registerSourceMessages } from "@/i18n/messageRegistry";
import acquisitionMessages from "@/i18n/messages/museumSquiggle.acquisition.en-US.json";
import dayZeroMessages from "@/i18n/messages/museumSquiggle.day0.en-US.json";
import squiggleMessages from "@/i18n/messages/museumSquiggle.en-US.json";
import hubMessages from "@/i18n/messages/museumSquiggle.hub.en-US.json";
import keptMessages from "@/i18n/messages/museumSquiggle.kept.en-US.json";
import loreMessages from "@/i18n/messages/museumSquiggle.lore.en-US.json";
import numbersMessages from "@/i18n/messages/museumSquiggle.numbers.en-US.json";
import snowfroMessages from "@/i18n/messages/museumSquiggle.snowfro.en-US.json";
import stepsMessages from "@/i18n/messages/museumSquiggle.steps.en-US.json";
import typesMessages from "@/i18n/messages/museumSquiggle.types.en-US.json";

/**
 * en-US copy for the Chromie Squiggle exhibition under
 * `/museum/network/series/chromie-squiggle`: the shell and explorer, then one
 * file per room. Import this module from every module that uses these keys
 * in a browser.
 */
export const MUSEUM_SQUIGGLE_MESSAGES = registerSourceMessages({
  ...squiggleMessages,
  ...hubMessages,
  ...typesMessages,
  ...dayZeroMessages,
  ...snowfroMessages,
  ...loreMessages,
  ...stepsMessages,
  ...numbersMessages,
  ...keptMessages,
  ...acquisitionMessages,
});
