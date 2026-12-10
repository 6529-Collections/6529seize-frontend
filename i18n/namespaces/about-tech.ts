import { registerSourceMessages } from "@/i18n/messageRegistry";
import aboutTechMessages from "@/i18n/messages/aboutTech.en-US.json";

/**
 * en-US copy for the tech pages under `/about/tech`: the index, each report
 * and the wallet authentication notes. Import this module from every module
 * that uses these keys in a browser; see `i18n/messages/en-US.complete.ts`.
 */
export const ABOUT_TECH_MESSAGES = registerSourceMessages(aboutTechMessages);
