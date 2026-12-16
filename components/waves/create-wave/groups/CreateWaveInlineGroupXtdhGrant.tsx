import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Button from "@/components/utils/button/Button";
import { ApiGroupBeneficiaryGrantMatchMode } from "@/generated/models/ApiGroupBeneficiaryGrantMatchMode";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";

export default function CreateWaveInlineGroupXtdhGrant({
  beneficiaryGrantId,
  beneficiaryGrantMatchMode,
  onRemove,
}: {
  readonly beneficiaryGrantId: ApiCreateGroupDescription["is_beneficiary_of_grant_id"];
  readonly beneficiaryGrantMatchMode: ApiCreateGroupDescription["is_beneficiary_of_grant_match_mode"];
  readonly onRemove: () => void;
}) {
  const locale = useBrowserLocale();
  if (!beneficiaryGrantId?.trim()) {
    return <p role="status">{t(locale, "network.groupFilter.grantRemoved")}</p>;
  }
  return (
    <div className="tw-space-y-3 tw-text-sm tw-text-iron-200">
      <p>
        {beneficiaryGrantMatchMode ===
        ApiGroupBeneficiaryGrantMatchMode.AllTokens
          ? t(locale, "network.groupFilter.allTokens")
          : t(locale, "network.groupFilter.anyToken")}
      </p>
      <p className="tw-break-all tw-font-mono">{beneficiaryGrantId}</p>
      <Button variant="destructiveOutline" size="sm" onClick={onRemove}>
        {t(locale, "network.groupFilter.removeGrantRule")}
      </Button>
    </div>
  );
}
