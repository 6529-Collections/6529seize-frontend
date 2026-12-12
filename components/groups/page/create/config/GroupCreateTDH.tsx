import {
  GROUP_CREATE_PANEL_STYLES,
  GROUP_CREATE_TITLE_STYLES,
  GROUP_CREATE_DESCRIPTION_STYLES,
} from "../GroupCreate.styles";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import GroupCreateNumericValue from "./common/GroupCreateNumericValue";
import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";
import CommonTabs from "@/components/utils/select/tabs/CommonTabs";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import { useNetworkGroup } from "@/components/groups/assignment/networkGroupContext";

export default function GroupCreateTDH({
  tdh,
  setTDH,
}: {
  readonly tdh: ApiCreateGroupDescription["tdh"];
  readonly setTDH: (tdh: ApiCreateGroupDescription["tdh"]) => void;
}) {
  // A group on the 6529 Network counts TDH alone, and a limit set here
  // counts TDH. A limit loaded from 6529.io may count more; the page says
  // so and offers to count TDH alone, rather than changing who is in the
  // group by itself.
  const networkGroup = useNetworkGroup();
  if (networkGroup) {
    const countsMore =
      (tdh.min !== null || tdh.max !== null) &&
      tdh.inclusion_strategy !== ApiGroupTdhInclusionStrategy.Tdh;
    return (
      <div className={GROUP_CREATE_PANEL_STYLES}>
        <div className="tw-mb-4">
          <p className={GROUP_CREATE_TITLE_STYLES}>TDH</p>
          <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
            Set the group&apos;s minimum TDH requirement.
          </p>
        </div>
        {countsMore && (
          <div className="tw-mb-4 tw-flex tw-flex-col tw-items-start tw-gap-2">
            <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
              This limit counts more than TDH. On the 6529 Network it can count
              TDH alone.
            </p>
            <button
              type="button"
              className="tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-px-3 tw-py-1.5 tw-text-sm tw-font-medium tw-text-iron-100 desktop-hover:hover:tw-bg-iron-700"
              onClick={() =>
                setTDH({
                  ...tdh,
                  inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
                })
              }
            >
              Count TDH alone
            </button>
          </div>
        )}
        <GroupCreateNumericValue
          value={tdh.min}
          label="TDH at least"
          labelId="floating_tdh"
          setValue={(value) =>
            setTDH({
              ...tdh,
              min: value,
              inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
            })
          }
        />
      </div>
    );
  }
  const modes: CommonSelectItem<ApiGroupTdhInclusionStrategy>[] = [
    {
      label: "TDH + xTDH",
      value: ApiGroupTdhInclusionStrategy.Both,
      key: ApiGroupTdhInclusionStrategy.Both,
    },
    {
      label: "TDH",
      value: ApiGroupTdhInclusionStrategy.Tdh,
      key: ApiGroupTdhInclusionStrategy.Tdh,
    },
  ];

  return (
    <div className={GROUP_CREATE_PANEL_STYLES}>
      <div className="tw-mb-4">
        <div
          data-group-criteria-tabs-row
          className="tw-flex tw-flex-col tw-items-start tw-justify-between tw-gap-4 sm:tw-flex-row sm:tw-items-center"
        >
          <div>
            <p className={GROUP_CREATE_TITLE_STYLES}>
              {tdh.inclusion_strategy === ApiGroupTdhInclusionStrategy.Both
                ? "TDH + xTDH"
                : tdh.inclusion_strategy}
            </p>
            <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
              Set the group&apos;s minimum{" "}
              {tdh.inclusion_strategy === ApiGroupTdhInclusionStrategy.Both
                ? "TDH + xTDH"
                : tdh.inclusion_strategy}{" "}
              requirement.
            </p>
          </div>
          <div data-group-criteria-tabs>
            <CommonTabs
              variant="connected"
              connectedSize="sm"
              items={modes}
              activeItem={tdh.inclusion_strategy}
              setSelected={(strategy) =>
                setTDH({ ...tdh, inclusion_strategy: strategy })
              }
              size="sm"
              fill={false}
              filterLabel="Group TDH Mode"
            />
          </div>
        </div>
      </div>
      <GroupCreateNumericValue
        value={tdh.min}
        label={`${
          tdh.inclusion_strategy === ApiGroupTdhInclusionStrategy.Both
            ? "TDH + xTDH"
            : tdh.inclusion_strategy
        } at least`}
        labelId="floating_tdh"
        setValue={(value) => setTDH({ ...tdh, min: value })}
      />
    </div>
  );
}
