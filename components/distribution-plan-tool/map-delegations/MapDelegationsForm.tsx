"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";

import type { AllowlistOperation } from "@/components/allowlist-tool/allowlist-tool.types";
import { AllowlistOperationCode } from "@/components/allowlist-tool/allowlist-tool.types";
import { distributionPlanApiPost } from "@/services/distribution-plan-api";
import { useContext, useState } from "react";
import DistributionPlanAddOperationBtn from "../common/DistributionPlanAddOperationBtn";
import { DistributionPlanToolContext } from "../DistributionPlanToolContext";

export default function MapDelegationsForm() {
  const locale = useBrowserLocale();

  const { distributionPlan, fetchOperations } = useContext(
    DistributionPlanToolContext
  );

  const [formValues, setFormValues] = useState<{
    delegationContract: string;
  }>({
    delegationContract: "",
  });

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFormValues({
      ...formValues,
      [event.target.name]: event.target.value,
    });
  };
  const [isLoading, setIsLoading] = useState(false);

  const addDelegation = async (): Promise<{ success: boolean }> => {
    if (!distributionPlan) return { success: false };
    setIsLoading(true);
    const endpoint = `/allowlists/${distributionPlan.id}/operations`;
    const { success, data } = await distributionPlanApiPost<AllowlistOperation>(
      {
        endpoint,
        body: {
          code: AllowlistOperationCode.MAP_RESULTS_TO_DELEGATED_WALLETS,
          params: {
            delegationContract: formValues.delegationContract.toLowerCase(),
          },
        },
      }
    );
    setIsLoading(false);
    if (!success || !data) {
      return { success: false };
    }
    fetchOperations(distributionPlan.id);
    setFormValues({
      delegationContract: "",
    });
    return { success: true };
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await addDelegation();
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="tw-flex tw-items-end tw-gap-x-4">
        <div className="tw-w-80">
          <label className="tw-block tw-text-sm tw-font-normal tw-leading-5 tw-text-iron-100">
            {t(locale, "emma.contractReturnDelegationsLabel")}
          </label>
          <div className="tw-mt-2">
            <input
              type="text"
              name="delegationContract"
              value={formValues.delegationContract}
              onChange={handleChange}
              required
              autoComplete="off"
              placeholder={t(locale, "emma.contractReturnDelegationsLabel")}
              className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-700/40 tw-px-3 tw-py-3 tw-text-base tw-font-light tw-text-white tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700/40 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-700 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
            />
          </div>
        </div>

        <div>
          <DistributionPlanAddOperationBtn loading={isLoading}>
            {t(locale, "emma.addContractAction")}
          </DistributionPlanAddOperationBtn>
        </div>
      </div>
    </form>
  );
}
