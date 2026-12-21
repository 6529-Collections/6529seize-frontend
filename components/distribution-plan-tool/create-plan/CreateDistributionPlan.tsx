"use client";

import "@/i18n/namespaces/emma";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import { distributionPlanApiPost } from "@/services/distribution-plan-api";
import { useId, useState } from "react";
import DistributionPlanPrimaryBtn from "../common/DistributionPlanPrimaryBtn";

export default function CreateDistributionPlan({
  onSuccess,
}: {
  onSuccess: (distributionPlanId: string) => void;
}) {
  const locale = useBrowserLocale();
  const fieldId = useId();
  const [formValues, setFormValues] = useState({
    name: "",
    description: "",
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormValues({
      ...formValues,
      [event.target.name]: event.target.value,
    });
  };

  const createPlan = async () => {
    if (!formValues.name || !formValues.description) return;
    setIsLoading(true);
    const { success, data } =
      await distributionPlanApiPost<AllowlistDescription>({
        endpoint: "/allowlists",
        body: {
          name: formValues.name,
          description: formValues.description,
        },
      });

    if (success && data?.id) {
      onSuccess(data.id);
    } else {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    await createPlan();
  };
  return (
    <div className="tw-p-6">
      <p className="tw-mb-0 tw-max-w-sm tw-text-lg tw-font-medium tw-text-white">
        {t(locale, "emma.plan.createNewDistributionPlanTitle")}
      </p>
      <form className="tw-mt-6" onSubmit={handleSubmit}>
        <div>
          <label className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-100">
            {t(locale, "emma.plan.nameHeading")}
          </label>
          <div className="tw-mt-2">
            <input
              type="text"
              name="name"
              value={formValues.name}
              onChange={handleChange}
              required
              autoComplete="off"
              placeholder={t(locale, "emma.plan.distributionNameInputHint")}
              className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-700/40 tw-px-3 tw-py-3 tw-text-base tw-font-light tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700/40 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
            />
          </div>
        </div>
        <div className="tw-mt-6">
          <label
            htmlFor={fieldId}
            className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-100"
          >
            {t(locale, "common.description")}
          </label>
          <div className="tw-mt-2">
            <input
              id={fieldId}
              type="text"
              name="description"
              value={formValues.description}
              onChange={handleChange}
              required
              autoComplete="off"
              placeholder={t(locale, "emma.plan.dropDescriptionInputHint")}
              className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-700/40 tw-px-3 tw-py-3 tw-text-base tw-font-light tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700/40 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
            />
          </div>
        </div>
        <div className="tw-mt-8 tw-flex tw-justify-end">
          <DistributionPlanPrimaryBtn
            loading={isLoading}
            type="submit"
            onClick={() => undefined}
            isDisabled={isLoading}
          >
            {t(locale, "emma.plan.actionCreate")}
          </DistributionPlanPrimaryBtn>
        </div>
      </form>
    </div>
  );
}
