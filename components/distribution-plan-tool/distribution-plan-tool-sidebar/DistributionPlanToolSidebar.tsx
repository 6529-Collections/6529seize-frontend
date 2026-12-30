"use client";

import type { SupportedLocale } from "@/i18n/locales";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { useContext } from "react";
import {
  DistributionPlanToolContext,
  DistributionPlanToolStep,
} from "../DistributionPlanToolContext";
import DistributionPlanStep from "./DistributionPlanStep";

export interface DistributionPlanStepDescription {
  label: string;
  description: string;
  key: DistributionPlanToolStep;
  order: number;
}

const getDistributionPlanSteps = (
  locale: SupportedLocale
): Record<DistributionPlanToolStep, DistributionPlanStepDescription> => ({
  [DistributionPlanToolStep.CREATE_PLAN]: {
    label: t(locale, "distributionPlanActions.createPlan"),
    description: t(locale, "distributionPlanActions.createPlanDescription"),
    key: DistributionPlanToolStep.CREATE_PLAN,
    order: 0,
  },
  [DistributionPlanToolStep.CREATE_SNAPSHOTS]: {
    label: t(locale, "distributionPlanActions.createSnapshots"),
    description: t(
      locale,
      "distributionPlanActions.createSnapshotsDescription"
    ),
    key: DistributionPlanToolStep.CREATE_SNAPSHOTS,
    order: 1,
  },
  [DistributionPlanToolStep.CREATE_CUSTOM_SNAPSHOT]: {
    label: t(locale, "distributionPlanActions.createCustomSnapshot"),
    description: t(
      locale,
      "distributionPlanActions.createCustomSnapshotDescription"
    ),
    key: DistributionPlanToolStep.CREATE_CUSTOM_SNAPSHOT,
    order: 2,
  },
  [DistributionPlanToolStep.CREATE_PHASES]: {
    label: t(locale, "distributionPlanActions.createPhases"),
    description: t(locale, "distributionPlanActions.createPhasesDescription"),
    key: DistributionPlanToolStep.CREATE_PHASES,
    order: 3,
  },
  [DistributionPlanToolStep.BUILD_PHASES]: {
    label: t(locale, "distributionPlanActions.buildPhases"),
    description: t(locale, "distributionPlanActions.buildPhasesDescription"),
    key: DistributionPlanToolStep.BUILD_PHASES,
    order: 4,
  },
  [DistributionPlanToolStep.MAP_DELEGATIONS]: {
    label: t(locale, "distributionPlanActions.mapDelegations"),
    description: t(locale, "distributionPlanActions.mapDelegationsDescription"),
    key: DistributionPlanToolStep.MAP_DELEGATIONS,
    order: 5,
  },
  [DistributionPlanToolStep.REVIEW]: {
    label: t(locale, "distributionPlanActions.review"),
    description: t(locale, "distributionPlanActions.reviewDescription"),
    key: DistributionPlanToolStep.REVIEW,
    order: 6,
  },
});

export default function DistributionPlanToolSidebar() {
  const locale = useBrowserLocale();
  const distributionPlanSteps = getDistributionPlanSteps(locale);
  const { step } = useContext(DistributionPlanToolContext);
  const steps = Object.values(distributionPlanSteps).sort(
    (firstStep, secondStep) => firstStep.order - secondStep.order
  );
  const activeStep = distributionPlanSteps[step];

  return (
    <>
      <nav
        aria-label={t(locale, "emma.plan.progressAccessibleName")}
        className="tw-w-full tw-border-0 tw-border-b tw-border-solid tw-border-iron-700 tw-px-4 tw-py-4 sm:tw-px-6 xl:tw-hidden"
      >
        <details className="tw-group">
          <summary className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-justify-between tw-gap-4 tw-rounded-lg tw-bg-iron-800 tw-px-4 tw-py-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 [&::-webkit-details-marker]:tw-hidden">
            <span className="tw-flex tw-min-w-0 tw-flex-col">
              <span className="tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-400">
                {t(locale, "distributionPlanActions.stepOf", {
                  step: formatInteger(locale, activeStep.order + 1),
                  count: formatInteger(locale, steps.length),
                })}
              </span>
              <span className="tw-truncate tw-text-sm tw-font-medium tw-text-white">
                {activeStep.label}
              </span>
            </span>
            <svg
              aria-hidden="true"
              className="tw-h-5 tw-w-5 tw-shrink-0 tw-text-iron-300 tw-transition-transform tw-duration-200 group-open:tw-rotate-180 motion-reduce:tw-transition-none"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M5 7.5L10 12.5L15 7.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </summary>
          <ol className="tw-mb-0 tw-mt-4 tw-list-none tw-overflow-hidden tw-border-0 tw-border-t tw-border-solid tw-border-iron-700 tw-px-2 tw-pb-0 tw-pt-5">
            {steps.map((stepItem) => (
              <DistributionPlanStep
                key={stepItem.key}
                step={stepItem}
                activeStepOrder={activeStep.order}
              />
            ))}
          </ol>
        </details>
      </nav>

      <nav
        aria-label={t(locale, "emma.plan.progressAccessibleName")}
        className="tw-hidden tw-min-h-screen tw-w-80 tw-shrink-0 tw-border-0 tw-border-l tw-border-solid tw-border-iron-600 tw-px-8 tw-pt-12 xl:tw-block 2xl:tw-w-96"
      >
        <ol className="tw-mb-0 tw-list-none tw-overflow-hidden tw-p-0">
          {steps.map((stepItem) => (
            <DistributionPlanStep
              key={stepItem.key}
              step={stepItem}
              activeStepOrder={activeStep.order}
            />
          ))}
        </ol>
      </nav>
    </>
  );
}
