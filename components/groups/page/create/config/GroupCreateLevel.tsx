import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/group-criteria";
import {
  GROUP_CREATE_PANEL_STYLES,
  GROUP_CREATE_TITLE_STYLES,
  GROUP_CREATE_DESCRIPTION_STYLES,
} from "../GroupCreate.styles";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import GroupCreateNumericValue from "./common/GroupCreateNumericValue";

export default function GroupCreateLevel({
  level,
  setLevel,
}: {
  readonly level: ApiCreateGroupDescription["level"];
  readonly setLevel: (level: ApiCreateGroupDescription["level"]) => void;
}) {
  const locale = useBrowserLocale();
  return (
    <div className={GROUP_CREATE_PANEL_STYLES}>
      <div className="tw-mb-4">
        <p className={GROUP_CREATE_TITLE_STYLES}>
          {t(locale, "network.groupFilter.level")}
        </p>
        <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
          {t(locale, "groupCriteria.level.setMinimum")}
        </p>
      </div>
      <GroupCreateNumericValue
        value={level.min}
        label={t(locale, "groupCriteria.level.minimumLabel")}
        labelId="floating_level"
        setValue={(value) => setLevel({ ...level, min: value })}
      />
    </div>
  );
}
