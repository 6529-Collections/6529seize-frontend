"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { useState } from "react";
import AllowlistToolCommonModalWrapper, {
  AllowlistToolModalSize,
} from "@/components/allowlist-tool/common/modals/AllowlistToolCommonModalWrapper";
import CreateDistributionPlan from "./CreateDistributionPlan";
import { useRouter } from "next/navigation";

export default function DistributionPlanToolCreatePlan() {
  const locale = useBrowserLocale();
  const [isNewPlanModalOpen, setIsNewPlanModalOpen] = useState(false);
  const router = useRouter();
  const onSuccess = (distributionPlanId: string) => {
    router.push(`/emma/plans/${distributionPlanId}`);
  };
  return (
    <>
      <button
        onClick={() => setIsNewPlanModalOpen(true)}
        type="button"
        className="tw-inline-flex tw-items-center tw-gap-x-2 tw-rounded-lg tw-border tw-border-primary-500 tw-bg-primary-500 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-transition tw-duration-300 tw-ease-out hover:tw-border-primary-600 hover:tw-bg-primary-600"
      >
        <svg
          className="-tw-ml-1 tw-h-5 tw-w-5"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 5V19M5 12H19"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {t(locale, "emma.plan.createNew")}
      </button>
      <AllowlistToolCommonModalWrapper
        showModal={isNewPlanModalOpen}
        onClose={() => setIsNewPlanModalOpen(false)}
        title={t(locale, "emma.plan.createNewDistributionPlanTitle")}
        modalSize={AllowlistToolModalSize.X_LARGE}
        showTitle={false}
      >
        <CreateDistributionPlan onSuccess={onSuccess} />
      </AllowlistToolCommonModalWrapper>
    </>
  );
}
