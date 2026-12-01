import { registerSourceMessages } from "@/i18n/messageRegistry";
import botGrantMessages from "@/i18n/messages/botGrant.en-US.json";

/**
 * en-US copy for the bots' device grant page, `/tools/bot-grant`. Import this
 * module from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const BOT_GRANT_MESSAGES = registerSourceMessages(botGrantMessages);
