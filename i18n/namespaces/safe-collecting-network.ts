import { registerSourceMessages } from "@/i18n/messageRegistry";
import safeCollectingMessages from "@/i18n/messages/safeCollecting.en-US.json";
import delegationTapGuideMessages from "@/i18n/messages/delegationTapGuide.en-US.json";
import safeCollectingNetworkMessages from "@/i18n/messages/safeCollectingNetwork.en-US.json";

/** Safe Collecting and TAP copy, including the 6529 Network variants. */
export const SAFE_COLLECTING_NETWORK_MESSAGES = registerSourceMessages({
  ...safeCollectingMessages,
  ...delegationTapGuideMessages,
  ...safeCollectingNetworkMessages,
});
