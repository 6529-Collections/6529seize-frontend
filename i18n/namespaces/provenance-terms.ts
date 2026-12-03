import { registerSourceMessages } from "@/i18n/messageRegistry";
import provenanceTermsMessages from "@/i18n/messages/provenanceTerms.en-US.json";

/**
 * en-US copy for the provenance profile's term pages under `/provenance/terms`. Import this module
 * from every module that uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const PROVENANCE_TERMS_MESSAGES = registerSourceMessages(
  provenanceTermsMessages
);
