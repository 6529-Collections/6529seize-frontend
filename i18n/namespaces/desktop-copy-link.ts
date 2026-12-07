import { registerSourceMessages } from "@/i18n/messageRegistry";
import desktopCopyLinkMessages from "@/i18n/messages/desktopCopyLink.en-US.json";

/**
 * en-US copy for "Copy link for another browser" in 6529 Desktop's connect
 * dialog, which loads only while the dialog waits for a browser sign-in.
 * Import this module from every module that uses these keys in a browser;
 * see `i18n/messages/en-US.complete.ts`.
 */
export const DESKTOP_COPY_LINK_MESSAGES = registerSourceMessages(
  desktopCopyLinkMessages
);
