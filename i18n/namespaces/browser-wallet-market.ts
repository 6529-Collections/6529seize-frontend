import { registerSourceMessages } from "@/i18n/messageRegistry";
import browserWalletMarketMessages from "@/i18n/messages/browserWalletMarket.en-US.json";

/**
 * en-US copy for trades, and for transactions already put to the wallet, on
 * 6529 Desktop's browser wallet page (`/browser-connector`). Import this module from every module that uses
 * these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const BROWSER_WALLET_MARKET_MESSAGES = registerSourceMessages(
  browserWalletMarketMessages
);
