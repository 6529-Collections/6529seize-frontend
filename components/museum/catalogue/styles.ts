/**
 * Class tokens the Museum's pages share, in the visual language the on-chain
 * pages established: dark ground, iron greys, primary-300 links.
 */

export const FOCUS_RING =
  "focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

/** Links inside sentences. */
export const TEXT_LINK = `tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-text-primary-200 ${FOCUS_RING}`;

/** Links that are list entries. */
export const LIST_LINK = `tw-break-words tw-text-primary-300 tw-no-underline hover:tw-text-primary-200 hover:tw-underline ${FOCUS_RING}`;

/** The reading column every Museum page sits in. */
export const PAGE_COLUMN =
  "tw-mx-auto tw-w-full tw-min-w-0 tw-max-w-[1324px] tw-px-4 sm:tw-px-6 lg:tw-px-8";

/** Quiet outlined control, at least 44 px tall on touch. */
export const QUIET_BUTTON = `tw-inline-flex tw-min-h-11 tw-items-center tw-justify-center tw-gap-2 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-black/60 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white disabled:tw-cursor-not-allowed disabled:tw-opacity-40 ${FOCUS_RING}`;
