import { registerSourceMessages } from "@/i18n/messageRegistry";
import xtdhMessages from "@/i18n/messages/xtdh.en-US.json";

/**
 * en-US copy for the xTDH stats, grant list and received collections on the
 * identity xTDH tab and `/xtdh`. Import this module from every module that
 * uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const XTDH_MESSAGES = registerSourceMessages(xtdhMessages);
