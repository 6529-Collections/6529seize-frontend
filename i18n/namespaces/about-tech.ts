import { registerSourceMessages } from "@/i18n/messageRegistry";
import aboutTechMessages from "@/i18n/messages/aboutTech.en-US.json";

/**
 * en-US copy for the tech pages under `/about/tech`: the index, each report
 * and the wallet authentication notes. Today only server-rendered modules use
 * these keys, and they import this module anyway. Any module that uses them
 * in a browser must import it; see `i18n/messages/en-US.complete.ts`.
 */
export const ABOUT_TECH_MESSAGES = registerSourceMessages(aboutTechMessages);
