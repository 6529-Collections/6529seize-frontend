import { registerSourceMessages } from "@/i18n/messageRegistry";
import xtdhEndingMessages from "@/i18n/messages/xtdhEnding.en-US.json";

/**
 * en-US copy for the xTDH ending notice, which shows only on the xTDH pages:
 * the identity xTDH tab, `/xtdh` and `/network/xtdh`. Import this module
 * from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const XTDH_ENDING_MESSAGES = registerSourceMessages(xtdhEndingMessages);
