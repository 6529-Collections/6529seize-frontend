import { registerSourceMessages } from "@/i18n/messageRegistry";
import transactionsMessages from "@/i18n/messages/transactions.en-US.json";

/**
 * en-US copy for the Transactions pages: `/transactions` and its Send,
 * Claim, Request and record screens. Import this module from every module
 * that uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const TRANSACTIONS_MESSAGES =
  registerSourceMessages(transactionsMessages);
