import { registerSourceMessages } from "@/i18n/messageRegistry";
import transactionsMessages from "@/i18n/messages/transactions.en-US.json";
import recordsAssetsMessages from "@/i18n/messages/transactions.records.assets.en-US.json";
import recordsCommonMessages from "@/i18n/messages/transactions.records.common.en-US.json";
import recordsIdentityMessages from "@/i18n/messages/transactions.records.identity.en-US.json";
import recordsMoneyMessages from "@/i18n/messages/transactions.records.money.en-US.json";
import recordsValidatorsMessages from "@/i18n/messages/transactions.records.validators.en-US.json";
import recordsWavesMessages from "@/i18n/messages/transactions.records.waves.en-US.json";

/**
 * en-US copy for the Transactions pages: `/transactions` and its Send,
 * Claim, Request and record screens. A transaction's record words are one
 * file per group of the page, so the groups can be edited apart: common
 * (the record's own words, shared refusals and every field's label),
 * identity, money, waves, assets and validators. Import this module from
 * every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const TRANSACTIONS_MESSAGES = registerSourceMessages({
  ...transactionsMessages,
  ...recordsCommonMessages,
  ...recordsIdentityMessages,
  ...recordsMoneyMessages,
  ...recordsWavesMessages,
  ...recordsAssetsMessages,
  ...recordsValidatorsMessages,
});
