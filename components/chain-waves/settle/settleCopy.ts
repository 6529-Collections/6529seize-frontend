/** The settle panel's words. */

/** The due line, with the fee as the site writes $fake6529 amounts. */
export const dueLine = (fee: string): string =>
  `This result is ready. Anyone in the wave can settle it; it costs about ${fee} $fake6529.`;

/** The due line while the fee isn't known. */
export const DUE_LINE_NO_FEE =
  "This result is ready. Anyone in the wave can settle it.";

export const PENDING_LINE =
  "Until someone settles it, this decision takes no new entries or votes. Later result times that pass before it's settled are skipped.";

/** Under a refusal that already says the result is due: what settling costs. */
export const costLine = (fee: string): string =>
  `It costs about ${fee} $fake6529.`;

/** A wallet whose request holds fewer entries than the node's size. */
export const fitLine = (fit: number): string =>
  `This wallet's request counts up to ${fit} entries at a time.`;

export const WORKING_OUT_FEE = "Working out the fee…";

export const FEE_UNKNOWN =
  "The fee couldn't be worked out. It tries again in a minute.";

export const NOT_SIZED =
  "This request can't be sized yet. It tries again in a minute.";

export const SETTLE_BUTTON = "Settle result";

export const continueButton = (n: number, m: number): string =>
  `Continue settling (${n} of ${m})`;

export const ALREADY_SETTLED = "Already settled";

/** A block took the request after the count closed, and charged it. */
export const alreadyPaidLine = (fee: string): string =>
  `Already settled; this request still paid its fee of ${fee} $fake6529.`;

/** The same, when the node didn't say what it charged. */
export const ALREADY_CHARGED =
  "Already settled; this request still paid its fee.";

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

/**
 * A due result's heading on a wave's results, when 6529.io has no name for
 * its competition: the decision's number on the 6529 Network.
 */
export const decisionLabel = (
  decisionNumber: number | null,
  decisionId: string
): string =>
  decisionNumber === null
    ? `Decision ${decisionId.slice(0, 6)}…${decisionId.slice(-4)}`
    : `Decision ${decisionNumber}`;

/** For wave runners, where a decision's settings are. */
export const RUNNER_NOTE =
  "6529.io doesn't settle results in your wave. When a result is ready, you or anyone in the wave settles it with one transaction.";
