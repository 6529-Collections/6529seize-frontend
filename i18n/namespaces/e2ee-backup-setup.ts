import { registerSourceMessages } from "@/i18n/messageRegistry";
import { E2EE_BACKUP_SETUP_MESSAGES as E2EE_BACKUP_SETUP_SOURCE } from "@/i18n/messages/e2ee-backup-setup";

/**
 * en-US copy for encrypted-chat backup setup, its inbox reminder and the last
 * step of encrypted-DM setup. Import this module from every module that uses
 * these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const E2EE_BACKUP_SETUP_MESSAGES = registerSourceMessages(
  E2EE_BACKUP_SETUP_SOURCE
);
