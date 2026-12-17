import { registerSourceMessages } from "@/i18n/messageRegistry";
import ratingDisplayMessages from "@/i18n/messages/ratingDisplay.en-US.json";

// Rating dialogs also open outside profile pages.
export const RATING_DISPLAY_MESSAGES =
  registerSourceMessages(ratingDisplayMessages);
