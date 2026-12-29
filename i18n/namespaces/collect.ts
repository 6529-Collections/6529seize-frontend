import { registerSourceMessages } from "@/i18n/messageRegistry";
import { COLLECT_MESSAGES as COLLECT_CORE_MESSAGES } from "@/i18n/messages/collect";
import { COLLECT_TDH_TARGET_MESSAGES } from "@/i18n/messages/collect-tdh-target";
import { EN_US_RECEIPT_MESSAGES } from "@/i18n/messages/collect-receipts";

export const COLLECT_MESSAGES = registerSourceMessages({
  ...COLLECT_CORE_MESSAGES,
  ...COLLECT_TDH_TARGET_MESSAGES,
  ...EN_US_RECEIPT_MESSAGES,
});
