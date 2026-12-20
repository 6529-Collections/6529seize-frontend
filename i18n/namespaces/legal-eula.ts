import { registerSourceMessages } from "@/i18n/messageRegistry";
import original from "@/i18n/messages/legalOriginalClauses.en-US.json";
import messages from "@/i18n/messages/legalEula.en-US.json";

export const LEGAL_EULA_MESSAGES = registerSourceMessages({
  ...messages,
  "legal.eula.houseRules2.p3": original["legal.eula.houseRules2.p3"],
});
