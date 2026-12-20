import { registerSourceMessages } from "@/i18n/messageRegistry";
import original from "@/i18n/messages/legalOriginalClauses.en-US.json";
import messages from "@/i18n/messages/legalCookies.en-US.json";

export const LEGAL_COOKIES_MESSAGES = registerSourceMessages({
  ...messages,
  "legal.cookies.performance.description":
    original["legal.cookies.performance.description"],
});
