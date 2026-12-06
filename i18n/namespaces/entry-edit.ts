import { registerSourceMessages } from "@/i18n/messageRegistry";
import entryEditMessages from "@/i18n/messages/entryEdit.en-US.json";

/**
 * en-US copy for editing a Meme card submission in its first 15 minutes: the
 * Edit action, the edit form's copy, the vote reset confirmation and the
 * refusals. Import this module from every module that uses these keys in a
 * browser; see `i18n/messages/en-US.complete.ts`.
 */
export const ENTRY_EDIT_MESSAGES = registerSourceMessages(entryEditMessages);
