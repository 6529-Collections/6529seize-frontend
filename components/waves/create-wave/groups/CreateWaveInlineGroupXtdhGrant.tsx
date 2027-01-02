import { focusWithinGroupEditor } from "@/components/groups/assignment/scrollCriteriaWithinParent";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Button from "@/components/utils/button/Button";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";

export default function CreateWaveInlineGroupXtdhGrant({
  beneficiaryGrantId,
  onRemove,
}: {
  readonly beneficiaryGrantId: ApiCreateGroupDescription["is_beneficiary_of_grant_id"];
  readonly onRemove: () => void;
}) {
  const locale = useBrowserLocale();
  if (!beneficiaryGrantId?.trim()) {
    return (
      <p role="status" tabIndex={-1} ref={focusWithinGroupEditor}>
        {t(locale, "network.groupFilter.ruleRemoved")}
      </p>
    );
  }
  return (
    <div className="tw-space-y-3 tw-text-sm tw-text-iron-200">
      <p>{t(locale, "network.groupFilter.inactiveHint")}</p>
      <Button
        variant="destructiveOutline"
        size="sm"
        onClick={onRemove}
        aria-label={[
          t(locale, "common.remove"),
          t(locale, "network.groupFilter.inactiveRule"),
        ].join(" · ")}
      >
        {t(locale, "common.remove")}
      </Button>
    </div>
  );
}
