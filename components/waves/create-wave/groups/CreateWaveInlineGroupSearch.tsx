import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-creation-settings";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import CreateWaveGroupSearchField from "./CreateWaveGroupSearchField";
import type { CreateWaveGroupSearchResultsLayout } from "./CreateWaveGroupSearchResults";

export default function CreateWaveInlineGroupSearch({
  defaultLabel,
  disabled,
  hasUnsavedGroup,
  selectedGroup,
  allowGroupClear = true,
  resultsLayout = "popover",
  onSelect,
}: {
  readonly defaultLabel: string;
  readonly disabled: boolean;
  readonly hasUnsavedGroup: boolean;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly allowGroupClear?: boolean;
  readonly resultsLayout?: CreateWaveGroupSearchResultsLayout;
  readonly onSelect: (group: ApiGroupDetails | null) => void;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-space-y-3">
      {hasUnsavedGroup && (
        <div className="tw-rounded-lg tw-border tw-border-solid tw-border-primary-500/20 tw-bg-primary-500/5 tw-p-3">
          <p className="tw-m-0 tw-mb-1 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-primary-300">
            {t(locale, "waves.create.groups.unsavedGroup")}
          </p>
          <p className="tw-m-0 tw-text-xs tw-font-medium tw-text-iron-300">
            {t(locale, "waves.creationSettings.groups.discardUnsavedWarning")}
          </p>
        </div>
      )}
      <CreateWaveGroupSearchField
        label={t(locale, "waves.creationSettings.groups.searchPlaceholder")}
        defaultLabel={defaultLabel}
        disabled={disabled}
        selectedGroup={selectedGroup}
        allowClear={allowGroupClear}
        resultsLayout={resultsLayout}
        onSelect={onSelect}
      />
    </div>
  );
}
