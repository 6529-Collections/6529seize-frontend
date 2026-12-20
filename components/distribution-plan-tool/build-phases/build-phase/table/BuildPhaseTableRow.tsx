import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import type { BuildPhasesPhaseComponent } from "@/components/distribution-plan-tool/build-phases/BuildPhases";
import DistributionPlanDeleteOperationButton from "@/components/distribution-plan-tool/common/DistributionPlanDeleteOperationButton";
import DistributionPlanTableRowWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableRowWrapper";

export default function BuildPhaseTableRow({
  component,
}: {
  component: BuildPhasesPhaseComponent;
}) {
  const locale = useBrowserLocale();
  let spotsText: string | null = null;
  if (component.spotsNotRan) {
    spotsText = t(locale, "distributionPlanActions.notAvailable");
  } else if (component.spots !== null && component.spots !== undefined) {
    spotsText = formatInteger(locale, component.spots);
  }
  return (
    <DistributionPlanTableRowWrapper>
      <td className="tw-whitespace-nowrap tw-py-4 tw-pl-4 tw-pr-3 tw-text-sm tw-font-medium tw-text-white sm:tw-pl-6">
        {component.name}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {component.description}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {spotsText}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-right tw-text-xs tw-font-normal tw-text-iron-300 sm:tw-pr-6">
        <DistributionPlanDeleteOperationButton
          allowlistId={component.allowlistId}
          order={component.order}
        />
      </td>
    </DistributionPlanTableRowWrapper>
  );
}
