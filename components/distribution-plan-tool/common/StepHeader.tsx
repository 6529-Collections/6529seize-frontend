"use client";

import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/distribution-plan-actions";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { AllowlistOperationCode } from "@/components/allowlist-tool/allowlist-tool.types";
import { downloadJsonFile } from "@/helpers/json-download.helpers";
import { useContext, useState } from "react";
import {
  DistributionPlanToolContext,
  DistributionPlanToolStep,
} from "../DistributionPlanToolContext";

const getStepMeta = (
  locale: SupportedLocale,
  phase: string
): Record<
  DistributionPlanToolStep,
  { title: string; description: string }
> => ({
  [DistributionPlanToolStep.CREATE_PLAN]: {
    title: t(locale, "distributionPlanActions.toolTitle"),
    description: t(locale, "distributionPlanActions.loading"),
  },
  [DistributionPlanToolStep.CREATE_SNAPSHOTS]: {
    title: t(locale, "distributionPlanActions.snapshotsTitle"),
    description: t(locale, "distributionPlanActions.snapshotsInstructions"),
  },
  [DistributionPlanToolStep.CREATE_CUSTOM_SNAPSHOT]: {
    title: t(locale, "distributionPlanActions.customSnapshotsTitle"),
    description: t(
      locale,
      "distributionPlanActions.customSnapshotsInstructions",
      { header: "Owner" }
    ),
  },
  [DistributionPlanToolStep.CREATE_PHASES]: {
    title: t(locale, "distributionPlanActions.phasesTitle"),
    description: t(locale, "distributionPlanActions.phasesInstructions"),
  },
  [DistributionPlanToolStep.BUILD_PHASES]: {
    title: "",
    description: t(locale, "distributionPlanActions.buildPhasesInstructions", {
      phase,
    }),
  },
  [DistributionPlanToolStep.MAP_DELEGATIONS]: {
    title: t(locale, "distributionPlanActions.delegationsTitle"),
    description: t(locale, "distributionPlanActions.delegationsInstructions"),
  },
  [DistributionPlanToolStep.REVIEW]: {
    title: t(locale, "distributionPlanActions.review"),
    description: t(locale, "distributionPlanActions.reviewInstructions"),
  },
});

export default function StepHeader({
  step,
  title = "",
  description = "",
}: {
  step: DistributionPlanToolStep;
  title?: string | undefined;
  description?: string | undefined;
}) {
  const locale = useBrowserLocale();
  const meta = getStepMeta(locale, description)[step];
  const { distributionPlan, operations, fetchOperations } = useContext(
    DistributionPlanToolContext
  );

  const [loading, setLoading] = useState(false);

  const getJson = ({
    id,
    name,
    description,
  }: {
    id: string;
    name: string;
    description: string;
  }) => {
    const data = JSON.stringify([
      {
        code: AllowlistOperationCode.CREATE_ALLOWLIST,
        params: {
          id,
          name,
          description,
        },
      },
      operations.map((operation) => ({
        code: operation.code,
        params: operation.params,
      })),
    ]);
    downloadJsonFile(data, "operations.json");
  };
  const downloadOperations = async () => {
    if (loading) {
      return;
    }
    if (!distributionPlan) {
      return;
    }
    setLoading(true);
    await fetchOperations(distributionPlan.id);
    const { id, name, description } = distributionPlan;
    getJson({ id, name, description });
    setLoading(false);
  };
  return (
    <div
      className={` ${
        step === DistributionPlanToolStep.CREATE_PLAN
          ? "tw-mx-auto tw-max-w-2xl"
          : ""
      } tw-flex tw-w-full tw-flex-col`}
    >
      <div className="tw-flex tw-w-full tw-flex-col tw-items-start tw-gap-2 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <h1 className="tw-mb-0 tw-min-w-0 tw-text-white">
          {meta.title} {title}
        </h1>
        <div className="tw-shrink-0">
          {step !== DistributionPlanToolStep.CREATE_PLAN && (
            <button
              type="button"
              className="tw-group tw-relative tw-flex tw-w-full tw-items-center tw-justify-center tw-gap-x-2 tw-whitespace-nowrap tw-rounded-lg tw-border-none tw-bg-transparent tw-py-2 tw-text-xs tw-font-medium tw-text-primary-300 tw-transition tw-duration-300 tw-ease-out hover:tw-underline"
              onClick={downloadOperations}
            >
              <svg
                className="-tw-ml-0.5 tw-h-4 tw-w-4 tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out group-hover:tw-translate-y-0.5"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M21 15V16.2C21 17.8802 21 18.7202 20.673 19.362C20.3854 19.9265 19.9265 20.3854 19.362 20.673C18.7202 21 17.8802 21 16.2 21H7.8C6.11984 21 5.27976 21 4.63803 20.673C4.07354 20.3854 3.6146 19.9265 3.32698 19.362C3 18.7202 3 17.8802 3 16.2V15M17 10L12 15M12 15L7 10M12 15V3"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {t(locale, "emma.plan.downloadOperations")}
            </button>
          )}
        </div>
      </div>
      <div className="tw-max-w-3xl">
        <p className="tw-mb-0 tw-block tw-text-base tw-font-light tw-text-iron-400">
          {meta.description}{" "}
          {step === DistributionPlanToolStep.BUILD_PHASES ? null : description}
        </p>
      </div>
    </div>
  );
}
