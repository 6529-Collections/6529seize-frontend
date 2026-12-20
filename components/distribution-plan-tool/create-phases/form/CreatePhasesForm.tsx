"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { AllowlistOperationCode } from "@/components/allowlist-tool/allowlist-tool.types";
import DistributionPlanAddOperationBtn from "@/components/distribution-plan-tool/common/DistributionPlanAddOperationBtn";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { getRandomObjectId } from "@/helpers/AllowlistToolHelpers";
import { distributionPlanApiPost } from "@/services/distribution-plan-api";
import { useContext, useState } from "react";

export default function CreatePhasesForm() {
  const locale = useBrowserLocale();
  const { distributionPlan, fetchOperations } = useContext(
    DistributionPlanToolContext
  );

  const [formValues, setFormValues] = useState<{
    name: string;
  }>({
    name: "",
  });
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormValues({
      ...formValues,
      [event.target.name]: event.target.value,
    });
  };
  const [isLoading, setIsLoading] = useState(false);

  const addPhase = async (): Promise<string | null> => {
    if (!distributionPlan) return null;
    setIsLoading(true);
    const endpoint = `/allowlists/${distributionPlan.id}/operations`;
    const phaseId = getRandomObjectId();
    const { success } = await distributionPlanApiPost({
      endpoint,
      body: {
        code: AllowlistOperationCode.ADD_PHASE,
        params: {
          id: phaseId,
          name: formValues.name,
          description: formValues.name,
        },
      },
    });

    if (!success) {
      setIsLoading(false);
      return null;
    }

    await fetchOperations(distributionPlan.id);
    setFormValues({
      name: "",
    });
    setIsLoading(false);
    return phaseId;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await addPhase();
  };
  return (
    <form
      onSubmit={handleSubmit}
      className="tw-grid tw-w-full tw-grid-cols-1 tw-gap-4 sm:tw-grid-cols-[20rem_auto] sm:tw-items-end sm:tw-justify-start"
    >
      <div className="tw-min-w-0">
        <label
          htmlFor="phase-name"
          className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-100"
        >
          {t(locale, "emma.plan.nameHeading")}
        </label>
        <div className="tw-mt-2">
          <input
            id="phase-name"
            type="text"
            name="name"
            value={formValues.name}
            onChange={handleChange}
            required
            autoComplete="off"
            placeholder={t(locale, "emma.plan.phaseNameInputHint")}
            className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-700/40 tw-px-3 tw-py-3 tw-text-base tw-font-light tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700/40 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
          />
        </div>
      </div>

      <div className="tw-w-full sm:tw-w-auto">
        <DistributionPlanAddOperationBtn loading={isLoading}>
          {t(locale, "emma.plan.actionAddPhase")}
        </DistributionPlanAddOperationBtn>
      </div>
    </form>
  );
}
