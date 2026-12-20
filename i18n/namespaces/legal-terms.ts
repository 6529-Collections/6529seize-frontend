import { registerSourceMessages } from "@/i18n/messageRegistry";
import original from "@/i18n/messages/legalOriginalClauses.en-US.json";
import messages from "@/i18n/messages/legalTerms.en-US.json";

export const LEGAL_TERMS_MESSAGES = registerSourceMessages({
  ...messages,
  "legal.terms.externalPlatforms.clause2":
    original["legal.terms.externalPlatforms.clause2"],
  "legal.terms.release.clause2": original["legal.terms.release.clause2"],
});
