import { registerSourceMessages } from "@/i18n/messageRegistry";
import chainSignCheckMessages from "@/i18n/messages/chainSignCheck.en-US.json";

/**
 * en-US copy for the check before signing on the 6529 Network's identity,
 * delegation and proxy TDH screens: what the change does, what the wallet
 * will show, and where the fee limit comes from. Import this module from
 * every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const CHAIN_SIGN_CHECK_MESSAGES = registerSourceMessages(
  chainSignCheckMessages
);
