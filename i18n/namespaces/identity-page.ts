import { registerSourceMessages } from "@/i18n/messageRegistry";
import identityPageMessages from "@/i18n/messages/identityPage.en-US.json";

/**
 * en-US copy for the identity page's 6529 chain parts: the header's dates,
 * the identity ring, and the Wallets, Validators, Control and History tabs.
 * Import this module from every module that uses these keys in a browser;
 * see `i18n/messages/en-US.complete.ts`.
 */
export const IDENTITY_PAGE_MESSAGES =
  registerSourceMessages(identityPageMessages);
