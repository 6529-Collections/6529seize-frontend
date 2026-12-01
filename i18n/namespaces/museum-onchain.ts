import { registerSourceMessages } from "@/i18n/messageRegistry";
import museumOnchainMessages from "@/i18n/messages/museumOnchain.en-US.json";

/**
 * en-US labels for the on-chain Museum reader's view (entity groups, record
 * families and kinds, relations, text groups), which the Museum catalogue
 * builds on. Import this module from every module that uses these keys in a
 * browser; see `i18n/messages/en-US.complete.ts`.
 */
export const MUSEUM_ONCHAIN_MESSAGES = registerSourceMessages(
  museumOnchainMessages
);
