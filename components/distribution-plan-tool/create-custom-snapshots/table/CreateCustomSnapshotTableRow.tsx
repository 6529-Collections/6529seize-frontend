import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import type { AllowlistCustomTokenPool } from "@/components/allowlist-tool/allowlist-tool.types";
import DistributionPlanTableRowWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableRowWrapper";

export default function CreateCustomSnapshotTableRow({
  snapshot,
}: {
  snapshot: AllowlistCustomTokenPool;
}) {
  const locale = useBrowserLocale();
  return (
    <DistributionPlanTableRowWrapper>
      <td className="tw-whitespace-nowrap tw-py-4 tw-pl-4 tw-pr-3 tw-text-sm tw-font-medium tw-text-white sm:tw-pl-6">
        {snapshot.name}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {formatInteger(locale, snapshot.walletsCount)}
      </td>
      <td className="tw-whitespace-nowrap tw-py-4 tw-pl-3 tw-pr-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {formatInteger(locale, snapshot.tokensCount)}
      </td>
    </DistributionPlanTableRowWrapper>
  );
}
