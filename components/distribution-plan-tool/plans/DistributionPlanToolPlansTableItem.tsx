"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";

import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import AllowlistToolLoader from "@/components/allowlist-tool/common/AllowlistToolLoader";
import { distributionPlanApiDelete } from "@/services/distribution-plan-api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DistributionPlanToolPlansTableItem({
  plan,
  onDeleted,
}: {
  plan: AllowlistDescription;
  onDeleted: (id: string) => void;
}) {
  const locale = useBrowserLocale();

  const router = useRouter();
  const planHref = `/emma/plans/${plan.id}`;

  const getDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear().toString().slice(-2);
    return `${day}/${month}/${year}`;
  };
  const date = getDate(plan.createdAt);

  const [loadingDelete, setLoadingDelete] = useState<boolean>(false);
  const onDelete = async () => {
    setLoadingDelete(true);
    const endpoint = `/allowlists/${plan.id}`;
    const { success } = await distributionPlanApiDelete({ endpoint });
    if (success) {
      onDeleted(plan.id);
      return;
    }
    setLoadingDelete(false);
  };

  return (
    <tr
      role="row"
      onClick={() => router.push(planHref)}
      className="tw-grid tw-cursor-pointer tw-grid-cols-[minmax(0,1fr)_auto] tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800/60 sm:tw-table-row"
    >
      <td
        role="cell"
        className="tw-col-span-2 tw-whitespace-normal tw-break-words tw-px-2 tw-py-4 tw-text-xs tw-font-normal tw-text-iron-300 sm:tw-px-3 sm:tw-pl-6"
      >
        <Link
          href={planHref}
          prefetch={false}
          onClick={(e) => e.stopPropagation()}
          className="tw-text-inherit tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        >
          {plan.name.trim() ? plan.name : plan.id}
        </Link>
      </td>
      <td
        role="cell"
        className="tw-col-span-2 tw-whitespace-normal tw-break-words tw-px-2 tw-py-4 tw-text-xs tw-font-normal tw-text-iron-300 sm:tw-px-3"
      >
        {plan.description}
      </td>
      <td
        role="cell"
        className="tw-whitespace-nowrap tw-px-2 tw-py-4 tw-text-xs tw-font-normal tw-text-iron-300 sm:tw-px-3"
      >
        {date}
      </td>
      <td
        role="cell"
        className="tw-whitespace-nowrap tw-px-2 tw-py-4 tw-text-right tw-text-xs tw-font-normal tw-text-iron-300 sm:tw-px-3 sm:tw-pr-6"
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          disabled={loadingDelete}
          type="button"
          title={t(locale, "emma.deleteAction")}
          className="tw-group tw-rounded-full tw-border-none tw-bg-iron-400/10 tw-p-2 tw-text-xs tw-font-medium tw-text-iron-400 tw-ring-1 tw-ring-inset tw-ring-iron-400/20"
        >
          {loadingDelete ? (
            <AllowlistToolLoader />
          ) : (
            <svg
              className="tw-h-4 tw-w-4 tw-transition tw-duration-300 tw-ease-out group-hover:tw-text-error"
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
      </td>
    </tr>
  );
}
