import { registerSourceMessages } from "@/i18n/messageRegistry";
import browserWalletNetworkMessages from "@/i18n/messages/browserWalletNetwork.en-US.json";

/**
 * en-US copy for 6529 Network signatures on 6529 Desktop's browser wallet
 * page (`/browser-connector`). Import this module from every module that
 * uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const BROWSER_WALLET_NETWORK_MESSAGES = registerSourceMessages(
  browserWalletNetworkMessages
);
