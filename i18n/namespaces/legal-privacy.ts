import { registerSourceMessages } from "@/i18n/messageRegistry";
import original from "@/i18n/messages/legalOriginalClauses.en-US.json";
import messages from "@/i18n/messages/legalPrivacy.en-US.json";

export const LEGAL_PRIVACY_MESSAGES = registerSourceMessages({
  ...messages,
  "legal.privacy.use.clause5": original["legal.privacy.use.clause5"],
});
