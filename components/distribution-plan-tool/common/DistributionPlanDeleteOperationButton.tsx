"use client";
import "@/i18n/namespaces/distribution-plan-actions";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";

import AllowlistToolLoader from "@/components/allowlist-tool/common/AllowlistToolLoader";
import { distributionPlanApiDelete } from "@/services/distribution-plan-api";
import { useContext, useState } from "react";
import { DistributionPlanToolContext } from "../DistributionPlanToolContext";

export default function DistributionPlanDeleteOperationButton({
  allowlistId,
  order,
}: {
  allowlistId: string;
  order: number;
}) {
  const locale = useBrowserLocale();

  const { runOperations } = useContext(DistributionPlanToolContext);
  const [loading, setLoading] = useState<boolean>(false);
  const onDelete = async () => {
    setLoading(true);
    const endpoint = `/allowlists/${allowlistId}/operations/${order}`;
    const { success } = await distributionPlanApiDelete({ endpoint });
    if (success) {
      await runOperations();
    }
    setLoading(false);
  };
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onDelete();
      }}
      disabled={loading}
      type="button"
      title={t(locale, "emma.deleteAction")}
      aria-label={t(locale, "distributionPlanActions.deleteOperation")}
      className="tw-group tw-inline-flex tw-size-9 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-white/10 tw-bg-iron-400/10 tw-p-0 tw-leading-none tw-text-iron-400 tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50 desktop-hover:hover:tw-border-error/40 desktop-hover:hover:tw-text-error"
    >
      {loading ? (
        <AllowlistToolLoader />
      ) : (
        <svg
          aria-hidden="true"
          className="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M9 3H15M3 6H21M19 6L18.2987 16.5193C18.1935 18.0975 18.1409 18.8867 17.8 19.485C17.4999 20.0118 17.0472 20.4353 16.5017 20.6997C15.882 21 15.0911 21 13.5093 21H10.4907C8.90891 21 8.11803 21 7.49834 20.6997C6.95276 20.4353 6.50009 20.0118 6.19998 19.485C5.85911 18.8867 5.8065 18.0975 5.70129 16.5193L5 6M10 10.5V15.5M14 10.5V15.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </button>
  );
}
