import { registerSourceMessages } from "@/i18n/messageRegistry";
import proxyTdhMessages from "@/i18n/messages/proxyTdh.en-US.json";

/**
 * en-US copy for proxy TDH on the 6529 Network: the identity page's Proxy TDH
 * tab and `/network/proxy-tdh`. Import this module from every module that
 * uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const PROXY_TDH_MESSAGES = registerSourceMessages(proxyTdhMessages);
