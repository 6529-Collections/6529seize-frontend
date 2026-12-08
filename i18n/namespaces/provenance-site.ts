import { registerSourceMessages } from "@/i18n/messageRegistry";
import provenanceSiteMessages from "@/i18n/messages/provenanceSite.en-US.json";

/**
 * en-US copy for the 6529 Provenance overview and deploy guide under `/provenance`. Import this module from every
 * module that uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const PROVENANCE_SITE_MESSAGES = registerSourceMessages(
  provenanceSiteMessages
);
