import "@/i18n/namespaces/emma";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import DistributionPlanTableHeaderWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableHeaderWrapper";

export default function CreateSnapshotTableHeader() {
  const locale = useBrowserLocale();
  return (
    <DistributionPlanTableHeaderWrapper>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-py-3 tw-pl-4 tw-pr-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400 sm:tw-pl-6"
      >
        {t(locale, "emma.snapshots.name")}
      </th>

      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.plan.statusHeading")}
      </th>

      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.contractNumberLabel")}
      </th>

      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.snapshots.blockNumber")}
      </th>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.snapshots.tokenIds")}
      </th>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.plan.consolidationHeading")}
      </th>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.walletsLabel")}
      </th>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      >
        {t(locale, "emma.plan.tokensHeading")}
      </th>
      <th
        scope="col"
        className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
      ></th>
    </DistributionPlanTableHeaderWrapper>
  );
}
