import { registerSourceMessages } from "@/i18n/messageRegistry";
import original from "@/i18n/messages/legalOriginalClauses.en-US.json";
import messages from "@/i18n/messages/legalDispute.en-US.json";

export const LEGAL_DISPUTE_MESSAGES = registerSourceMessages({
  ...messages,
  "legal.dispute.intro.clause2": original["legal.dispute.intro.clause2"],
});
