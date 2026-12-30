// Setup, the wait for activation and active validation.

import type { ReactNode } from "react";

import { ABOUT_CARD_CLASS_NAME } from "@/components/about/AboutLayout";
import source from "@/i18n/messages/validatorGuide.en-US.json";

import { GuideCaption, GuideMarker, GuideText } from "./ValidatorGuideText";

const ICON = {
  width: 40,
  height: 40,
  viewBox: "0 0 40 40",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  className: "tw-text-primary-300",
};

// A computer with the app's window on its screen.
const COMPUTER = (
  <svg {...ICON}>
    <rect x="5" y="7" width="30" height="20" rx="2" />
    <path d="M15 33h10M20 27v6" />
    <rect x="11" y="12" width="18" height="10" rx="1.5" />
    <path d="M14 17h5" />
  </svg>
);

// A wallet with a pen: one signature.
const WALLET = (
  <svg {...ICON}>
    <rect x="4" y="11" width="24" height="18" rx="3" />
    <path d="M4 16h24M21 22h3" />
    <path d="m26 33 9-9-3-3-9 9-1 4z" />
  </svg>
);

// A calendar with a check: the daily signature and the chain's votes.
const DAILY = (
  <svg {...ICON}>
    <rect x="6" y="9" width="28" height="25" rx="2.5" />
    <path d="M6 16h28M13 5v7M27 5v7" />
    <path d="m14 25 4 4 8-8" />
  </svg>
);

const STEPS: readonly {
  readonly icon: ReactNode;
  readonly title: string;
  readonly text: string;
}[] = [
  {
    icon: WALLET,
    title: source["validatorGuide.reading.diagram.setupTitle"],
    text: source["validatorGuide.reading.diagram.setupBody"],
  },
  {
    icon: COMPUTER,
    title: source["validatorGuide.reading.diagram.waitingTitle"],
    text: source["validatorGuide.reading.diagram.waitingBody"],
  },
  {
    icon: DAILY,
    title: source["validatorGuide.reading.diagram.activeTitle"],
    text: source["validatorGuide.reading.diagram.activeBody"],
  },
];

/** The three steps of running a validator, left to right, or top to bottom on a phone. */
export default function ValidatorGuideDiagram() {
  return (
    <figure className="tw-m-0 tw-mt-8">
      <figcaption className="tw-sr-only">
        <GuideCaption captionKey="diagram" />
      </figcaption>
      <ol className="tw-m-0 tw-grid tw-list-none tw-gap-8 tw-p-0 md:tw-grid-cols-3 md:tw-gap-10">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className={`${ABOUT_CARD_CLASS_NAME} tw-relative tw-flex tw-items-start tw-gap-4 tw-p-5 md:tw-flex-col md:tw-gap-3`}
          >
            <span className="tw-flex-none">{step.icon}</span>
            <div className="tw-min-w-0 tw-break-words">
              <p className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-400">
                <GuideMarker kind="step" index={index} />
              </p>
              <p className="tw-m-0 tw-mt-1 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50">
                <GuideText text={step.title} />
              </p>
              <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-300">
                <GuideText text={step.text} />
              </p>
            </div>
            {index < STEPS.length - 1 && (
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="tw-absolute tw-text-primary-300 max-md:-tw-bottom-7 max-md:tw-left-1/2 max-md:-tw-translate-x-1/2 max-md:tw-rotate-90 md:-tw-right-8 md:tw-top-1/2 md:-tw-translate-y-1/2"
              >
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            )}
          </li>
        ))}
      </ol>
    </figure>
  );
}
