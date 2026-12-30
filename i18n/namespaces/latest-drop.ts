import { registerSourceMessages } from "@/i18n/messageRegistry";
import latestDropMessages from "@/i18n/messages/latestDrop.en-US.json";

// Register the poster controls and retry copy only where Latest Drop loads.
export const LATEST_DROP_MESSAGES = registerSourceMessages(latestDropMessages);
