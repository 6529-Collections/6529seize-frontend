/** The settle panel's words. */

/** The due line, with the fee as the site writes $fake6529 amounts. */
export const dueLine = (fee: string): string =>
  `This result is ready. Anyone in the wave can settle it; it costs about ${fee} $fake6529.`;

/** The due line while the fee isn't known. */
export const DUE_LINE_NO_FEE =
  "This result is ready. Anyone in the wave can settle it.";

export const PENDING_LINE =
  "Until someone settles it, this decision takes no new entries or votes. Later result times that pass before it's settled are skipped.";

export const SETTLE_BUTTON = "Settle result";

export const continueButton = (n: number, m: number): string =>
  `Continue settling (${n} of ${m})`;

export const ALREADY_SETTLED = "Already settled";

export const SETTLED = "Settled.";

export const lowBalanceLine = (fee: string): string =>
  `You need about ${fee} $fake6529 in this wallet to settle.`;

export const CONNECT_WALLET =
  "Connect your wallet to act on the 6529 Network.";

/** Settling didn't load when the button was pressed. */
export const NOT_LOADED = "This part of the page didn't load. Try again.";

/** The panel itself didn't load. */
export const PANEL_NOT_LOADED =
  "This part of the page didn't load. Reload the page to try again.";

/** For wave runners, where a decision's settings are. */
export const RUNNER_NOTE =
  "6529.io doesn't settle results in your wave. When a result is ready, you or anyone in the wave settles it with one transaction.";
