import { registerSourceMessages } from "@/i18n/messageRegistry";
import safeCollectingNetworkMessages from "@/i18n/messages/safeCollectingNetwork.en-US.json";

/**
 * en-US copy for Safe Collecting, the TAP guide and the consolidation guide
 * once identities live on the 6529 Network (the chain flows are on): the
 * identity-based setup, its tasks and cautions, and the label on the
 * NFTDelegation contract tools. Import this module from every module that uses
 * these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const SAFE_COLLECTING_NETWORK_MESSAGES = registerSourceMessages(
  safeCollectingNetworkMessages
);
