// Tailwind classes shared by the 6529 Provenance pages: the overview, the explorer, the deploy guide
// and the deploy wizard. The governance console keeps its own copy in governance/_components/ui.ts.

const FOCUS =
  "focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

export const PAGE =
  "tailwind-scope tw-mx-auto tw-flex tw-w-full tw-max-w-4xl tw-flex-col tw-gap-8 tw-px-4 tw-pb-16 tw-pt-6 sm:tw-px-6";
export const CARD =
  "tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-4 sm:tw-p-5";
export const INPUT = `tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-50 placeholder:tw-text-iron-500 ${FOCUS}`;
export const BUTTON = `tw-inline-flex tw-min-h-10 tw-items-center tw-justify-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-50 tw-no-underline hover:tw-bg-iron-800 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 ${FOCUS}`;
export const PRIMARY = `tw-inline-flex tw-min-h-10 tw-items-center tw-justify-center tw-gap-2 tw-rounded-lg tw-border-0 tw-bg-primary-500 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-white tw-no-underline hover:tw-bg-primary-600 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 ${FOCUS}`;
export const LABEL = "tw-text-sm tw-font-medium tw-text-iron-200";
export const HINT = "tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400";
export const MONO = "tw-break-all tw-font-mono tw-text-xs tw-text-iron-200";
export const ERROR_TEXT = "tw-m-0 tw-text-sm tw-text-error";
export const H1 =
  "tw-m-0 tw-text-3xl tw-font-semibold tw-tracking-tight tw-text-iron-50 sm:tw-text-4xl";
export const H2 = "tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-50";
export const H3 = "tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50";
export const LEAD = "tw-m-0 tw-text-lg tw-leading-8 tw-text-iron-200";
export const PROSE = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
export const SMALL = "tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300";
export const LINK = `tw-rounded-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400 ${FOCUS}`;
export const NOTICE =
  "tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900/60 tw-p-3 tw-text-sm tw-leading-6 tw-text-iron-200";
export const CAUTION =
  "tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-yellow-500/40 tw-bg-yellow-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-yellow-100";
export const STOP =
  "tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-red-500/50 tw-bg-red-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-red-100";
export const SUCCESS =
  "tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-green-500/40 tw-bg-green-500/10 tw-p-3 tw-text-sm tw-leading-6 tw-text-green-100";
