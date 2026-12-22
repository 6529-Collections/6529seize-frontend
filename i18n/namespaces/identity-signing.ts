import { registerSourceMessages } from "@/i18n/messageRegistry";
import source from "@/i18n/messages/identitySigning.en-US.json";

// Only the identity wallet and browser key tools need these instructions.
export const IDENTITY_SIGNING_MESSAGES = registerSourceMessages(source);
