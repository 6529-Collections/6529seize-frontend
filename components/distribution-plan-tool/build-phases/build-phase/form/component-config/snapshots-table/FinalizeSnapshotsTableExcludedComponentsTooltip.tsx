import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";
import type { BuildPhasesPhase } from "@/components/distribution-plan-tool/build-phases/BuildPhases";
import DistributionPlanTableBodyWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableBodyWrapper";
import DistributionPlanTableHeaderWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableHeaderWrapper";
import DistributionPlanTableRowWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableRowWrapper";
import DistributionPlanTableWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableWrapper";

interface ExcludedComponent {
  readonly id: string;
  readonly name: string;
  readonly phaseName: string;
}

export default function FinalizeSnapshotsTableExcludedComponentsTooltip({
  excludedComponents,
  phases,
}: {
  excludedComponents: string[];
  phases: BuildPhasesPhase[];
}) {
  const locale = useBrowserLocale();

  const components = phases.reduce<ExcludedComponent[]>((acc, phase) => {
    const phaseName = phase.name;
    return [
      ...acc,
      ...phase.components
        .filter((component) => excludedComponents.includes(component.id))
        .map((component) => ({
          id: component.id,
          name: component.name,
          phaseName,
        })),
    ];
  }, []);

  return (
    <DistributionPlanTableWrapper>
      <DistributionPlanTableHeaderWrapper>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-py-3 tw-pl-4 tw-pr-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400 sm:tw-pl-6"
        >
          {t(locale, "emma.nameLabel")}
        </th>
        <th
          scope="col"
          className="tw-whitespace-nowrap tw-px-3 tw-py-3 tw-text-left tw-text-[0.6875rem] tw-font-medium tw-uppercase tw-leading-[1.125rem] tw-tracking-[0.25px] tw-text-iron-400"
        >
          {t(locale, "emma.phaseLabel")}
        </th>
      </DistributionPlanTableHeaderWrapper>
      <DistributionPlanTableBodyWrapper>
        {components.map((component) => (
          <DistributionPlanTableRowWrapper key={component.id}>
            <td className="tw-whitespace-nowrap tw-py-4 tw-pl-4 tw-pr-3 tw-text-sm tw-font-medium tw-text-white sm:tw-pl-6">
              {component.name}
            </td>
            <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
              {component.phaseName}
            </td>
          </DistributionPlanTableRowWrapper>
        ))}
      </DistributionPlanTableBodyWrapper>
    </DistributionPlanTableWrapper>
  );
}
