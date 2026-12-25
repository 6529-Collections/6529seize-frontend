import { registerSourceMessages } from "@/i18n/messageRegistry";
import provenanceExplorerMessages from "@/i18n/messages/provenanceExplorer.en-US.json";

/**
 * en-US copy for the registry explorer at `/provenance/explore`. Import this module from every
 * module that uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const PROVENANCE_EXPLORER_MESSAGES = registerSourceMessages(
  provenanceExplorerMessages
);
