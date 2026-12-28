import type { ReactNode } from "react";

const PANEL = "tw-@container/own tw-scroll-mt-24 tw-rounded-xl tw-bg-iron-950";
const HEADER =
  "tw-flex tw-items-center tw-justify-between tw-gap-4 tw-px-5 tw-pt-4 @xl/own:tw-px-7 @xl/own:tw-pt-5";
export const ROW_FIRST =
  "tw-grid tw-gap-x-16 tw-gap-y-5 tw-px-5 tw-pb-6 tw-pt-2 @xl/own:tw-px-7 @xl/own:tw-pb-7 @xl/own:tw-pt-3 @4xl/own:tw-grid-cols-[minmax(0,20rem)_minmax(0,1fr)]";
export const ROW =
  "tw-grid tw-gap-x-16 tw-gap-y-5 tw-px-5 tw-py-6 @xl/own:tw-px-7 @xl/own:tw-py-7 @4xl/own:tw-grid-cols-[minmax(0,20rem)_minmax(0,1fr)] tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06]";
const TITLE =
  "tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-50 focus:tw-outline-none";
export const SUBTITLE =
  "tw-m-0 tw-text-base tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-50";
export const HELP =
  "tw-m-0 tw-text-meta tw-leading-5 tw-text-iron-400 tw-text-pretty";
export const LABEL =
  "tw-mb-2 tw-block tw-text-meta tw-font-medium tw-leading-5 tw-text-iron-300";
const FIELD_BASE =
  "tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-white/[0.04] tw-shadow-none tw-ring-1 tw-ring-inset tw-ring-white/[0.07] [font-family:inherit] tw-text-base sm:tw-text-sm tw-text-iron-100 tw-transition-colors tw-duration-150 placeholder:tw-text-iron-500 hover:tw-ring-white/[0.14] contrast-more:tw-ring-iron-500 contrast-more:hover:tw-ring-iron-400 contrast-more:focus:tw-ring-primary-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 focus-visible:tw-bg-black/40 disabled:tw-cursor-not-allowed disabled:tw-opacity-50";

export const INPUT = `${FIELD_BASE} tw-h-11 tw-px-3.5 tw-py-0`;
export const SELECT = `${FIELD_BASE} tw-relative tw-h-11 tw-cursor-pointer tw-ps-3.5 tw-pe-10 tw-py-0 tw-text-start`;
export const TEXTAREA = `${FIELD_BASE} tw-min-h-24 tw-resize-y tw-px-3.5 tw-py-3 tw-leading-6`;

export default function IdentityFormPanel({
  id,
  heading,
  embedded,
  children,
}: {
  readonly id: string;
  readonly heading: string;
  readonly embedded?: boolean;
  readonly children: ReactNode;
}) {
  if (embedded) return children;
  const titleId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={titleId} className={PANEL}>
      <div className={HEADER}>
        <h2 id={titleId} tabIndex={-1} className={TITLE}>
          {heading}
        </h2>
      </div>
      {children}
    </section>
  );
}
