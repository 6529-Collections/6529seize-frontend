import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/group-criteria";
import {
  GROUP_CREATE_PANEL_STYLES,
  GROUP_CREATE_TITLE_STYLES,
  GROUP_CREATE_DESCRIPTION_STYLES,
} from "../GroupCreate.styles";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import GroupCreateDirection from "./common/GroupCreateDirection";
import IdentitySearch, {
  IdentitySearchSize,
} from "@/components/utils/input/identity/IdentitySearch";
import GroupCreateNumericValue from "./common/GroupCreateNumericValue";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { useNetworkGroup } from "@/components/groups/assignment/networkGroupContext";

export default function GroupCreateCIC({
  cic,
  setCIC,
}: {
  readonly cic: ApiCreateGroupDescription["cic"];
  readonly setCIC: (cic: ApiCreateGroupDescription["cic"]) => void;
}) {
  const locale = useBrowserLocale();
  // A group on the 6529 Network counts everyone's NIC, not one person's.
  // A person loaded from 6529.io stays shown, so it can be removed.
  const networkGroup = useNetworkGroup();
  const personSet = Boolean(cic.user_identity?.trim());
  const showPerson = !networkGroup || personSet;
  const IDENTITY_LABEL: Record<ApiGroupFilterDirection, string> = {
    [ApiGroupFilterDirection.Received]: t(locale, "groupCriteria.fromIdentity"),
    [ApiGroupFilterDirection.Sent]: t(locale, "groupCriteria.toIdentity"),
  };

  const identityLabel = cic.direction
    ? IDENTITY_LABEL[cic.direction]
    : t(locale, "user.profile.tabs.identity");
  return (
    <div className={GROUP_CREATE_PANEL_STYLES}>
      <div className="tw-flex tw-flex-col">
        <div className="tw-mb-4">
          <p className={GROUP_CREATE_TITLE_STYLES}>NIC</p>
          <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
            {networkGroup
              ? t(locale, "groupCriteria.nic.specifyOnly")
              : t(locale, "groupCriteria.nic.specifyWithGiver")}
          </p>
        </div>
        {!networkGroup && cic.user_identity && cic.direction !== null && (
          <div className="tw-mb-4">
            <GroupCreateDirection
              direction={cic.direction}
              label="NIC"
              setDirection={(direction) => setCIC({ ...cic, direction })}
            />
          </div>
        )}
        {networkGroup && personSet && (
          <p className={`tw-mb-4 ${GROUP_CREATE_DESCRIPTION_STYLES}`}>
            {t(locale, "groupCriteria.nic.limitIncludesEveryone")}
          </p>
        )}
        <div className="tw-flex tw-flex-col tw-gap-x-3 tw-gap-y-4 lg:tw-gap-y-5">
          {showPerson && (
            <IdentitySearch
              size={IdentitySearchSize.SM}
              identity={cic.user_identity}
              label={identityLabel}
              setIdentity={(identity) =>
                setCIC({ ...cic, user_identity: identity })
              }
            />
          )}
          <GroupCreateNumericValue
            value={cic.min}
            label={t(locale, "groupCriteria.nic.minimumLabel")}
            labelId="floating_cic"
            setValue={(value) => setCIC({ ...cic, min: value })}
          />
        </div>
      </div>
    </div>
  );
}
