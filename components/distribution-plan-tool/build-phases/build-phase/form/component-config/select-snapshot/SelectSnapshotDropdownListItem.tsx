"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { formatAssetCount } from "@/components/distribution-plan-tool/review-distribution-plan/table/ReviewDistributionPlanTableSubscription.utils";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  getDropdownOptionStateClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { Pool } from "@/components/allowlist-tool/allowlist-tool.types";
import type { DistributionPlanSnapshot } from "@/components/distribution-plan-tool/build-phases/build-phase/form/BuildPhaseFormConfigModal";
import { assertUnreachable } from "@/helpers/AllowlistToolHelpers";
import { ListboxOption } from "@headlessui/react";

export default function SelectSnapshotDropdownListItem({
  snapshot,
}: Readonly<{
  snapshot: DistributionPlanSnapshot;
}>) {
  const locale = useBrowserLocale();
  const subTitle = getPoolLabel(snapshot.poolType, locale);
  return (
    <ListboxOption
      as="li"
      value={snapshot}
      className={({ selected }) =>
        `tw-group tw-relative tw-cursor-pointer tw-select-none tw-rounded-lg tw-py-2.5 tw-pl-3 tw-pr-9 tw-transition motion-reduce:tw-transition-none ${getDropdownOptionStateClasses(selected)}`
      }
    >
      {({ selected }) => (
        <>
          <div className="tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-4 tw-pr-4">
            <div className="tw-min-w-0 tw-flex-1">
              <span className="tw-block tw-truncate tw-font-normal">
                {snapshot.name}
              </span>
            </div>

            <div className="tw-min-w-0 tw-flex-1 tw-text-right">
              <span className="tw-block tw-truncate tw-text-xs tw-font-light tw-text-iron-400">
                {subTitle}
              </span>
            </div>
            <div className="tw-min-w-0 tw-flex-1 tw-text-right">
              <span className="tw-block tw-truncate tw-pl-2 tw-text-xs tw-font-light tw-text-iron-400">
                {getWalletCountLabel(locale, snapshot.walletsCount)}
              </span>
            </div>
          </div>

          {selected && (
            <span className="tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-4 tw-text-white">
              <svg
                className={`tw-h-5 tw-w-5 ${DROPDOWN_CHECKMARK_CLASSES}`}
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
          )}
        </>
      )}
    </ListboxOption>
  );
}

function getPoolLabel(poolType: Pool, locale: SupportedLocale): string {
  switch (poolType) {
    case Pool.TOKEN_POOL:
      return t(locale, "emma.phase.snapshot");
    case Pool.CUSTOM_TOKEN_POOL:
      return t(locale, "emma.phase.customSnapshot");
    case Pool.WALLET_POOL:
      return t(locale, "emma.phase.wallets");
    default:
      return assertUnreachable(poolType);
  }
}

function getWalletCountLabel(
  locale: SupportedLocale,
  walletsCount: number | null
): string {
  if (walletsCount === null) {
    return t(locale, "emma.phase.wallets");
  }
  return formatAssetCount(
    locale,
    "emma.review.walletsOne",
    "emma.review.walletsOther",
    walletsCount
  );
}
