import { registerSourceMessages } from "@/i18n/messageRegistry";
import collectForwardingMessages from "@/i18n/messages/collectForwarding.en-US.json";

/**
 * en-US copy for Collect trades sent through 6529 Desktop's browser wallet:
 * estimated fees, late transactions and the check whether anything was
 * sent. Import this module from every module that uses these keys in a
 * browser; see `i18n/messages/en-US.complete.ts`.
 */
export const COLLECT_FORWARDING_MESSAGES = registerSourceMessages(
  collectForwardingMessages
);
