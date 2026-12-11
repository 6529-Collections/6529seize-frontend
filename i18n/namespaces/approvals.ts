import { registerSourceMessages } from "@/i18n/messageRegistry";
import approvalsMessages from "@/i18n/messages/approvals.en-US.json";

/**
 * en-US copy for the 6529 Approvals page, `/network/approvals`. The page is
 * rendered on the server, which registers every namespace. Import this module
 * from any module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const APPROVALS_MESSAGES = registerSourceMessages(approvalsMessages);
