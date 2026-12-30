import { registerSourceMessages } from "@/i18n/messageRegistry";
import xtdhRecordMessages from "@/i18n/messages/xtdhRecord.en-US.json";

/**
 * en-US copy for the xTDH record notice on your own identity page. Import
 * this module from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const XTDH_RECORD_MESSAGES = registerSourceMessages(xtdhRecordMessages);
