import { registerSourceMessages } from "@/i18n/messageRegistry";
import saveToDeviceMessages from "@/i18n/messages/saveToDevice.en-US.json";
import { EN_US_SAVE_OUTCOMES } from "@/i18n/messages/artwork-share";

/**
 * en-US copy for phone apps that save files to the device: the Share controls
 * beside Download, the file and resolution names they carry, and the messages
 * that say where a saved file went. Only download surfaces use it, so it stays
 * out of the root dictionary. Import this module from every module that uses
 * these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const SAVE_TO_DEVICE_MESSAGES = registerSourceMessages({
  ...saveToDeviceMessages,
  ...EN_US_SAVE_OUTCOMES,
});
