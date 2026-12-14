import { registerSourceMessages } from "@/i18n/messageRegistry";
import waveChainSettingsMessages from "@/i18n/messages/waveChainSettings.en-US.json";

/**
 * en-US copy for a moved wave's settings on the 6529 Network: who can change
 * them, and what the Configuration panel says after a change. Import this
 * module from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const WAVE_CHAIN_SETTINGS_MESSAGES = registerSourceMessages(
  waveChainSettingsMessages
);
