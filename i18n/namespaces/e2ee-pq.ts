import { registerSourceMessages } from "@/i18n/messageRegistry";
import { E2EE_PQ_MESSAGES as E2EE_PQ_SOURCE } from "@/i18n/messages/e2ee-pq";

/**
 * en-US copy for post-quantum device approval in encrypted chats. Import
 * this module from every module that uses these keys in a browser; see
 * `i18n/messages/en-US.complete.ts`.
 */
export const E2EE_PQ_MESSAGES = registerSourceMessages(E2EE_PQ_SOURCE);
