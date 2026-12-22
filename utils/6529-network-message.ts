import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

// These matches depend on the API's English wording: the API sends its 6529
// Network refusals as English sentences, and the site recognizes them by the
// words below. If the API rewords or translates them, the matches stop
// working and the messages fall back to the generic error handling.

/**
 * The API refuses a change in a wave that moved to the 6529 Network with
 * code WAVES_ON_CHAIN and a sentence containing these words, meant for API
 * clients.
 */
const WAVES_ON_CHAIN_WORDING =
  "this change is made there now, not through this route";

/**
 * True for a sentence about the 6529 Network, such as the API's 423 refusal
 * of a change that is made on the 6529 Network now. Such sentences are plain
 * words for the user, never a connection problem.
 */
export const mentions6529Network = (message: string): boolean =>
  message.toLowerCase().includes("6529 network");

/**
 * True for the API's WAVES_ON_CHAIN refusal, which the site shows with its
 * own line (`getWavesOnChainRefusedMessage`) instead of the API's wording.
 */
export const isWavesOnChainRefusal = (message: string): boolean =>
  message.toLowerCase().includes(WAVES_ON_CHAIN_WORDING);

/** The site's own line for a change refused because its wave moved. */
export const getWavesOnChainRefusedMessage = (
  locale: MessageLocale = DEFAULT_LOCALE
): string => t(locale, "wavesMove.onChainRefused");
