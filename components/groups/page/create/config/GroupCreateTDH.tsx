import { focusWithinGroupEditor } from "@/components/groups/assignment/scrollCriteriaWithinParent";
import { formatInteger } from "@/i18n/format";
import { useEffect, useRef } from "react";
import {
  GROUP_CREATE_PANEL_STYLES,
  GROUP_CREATE_TITLE_STYLES,
  GROUP_CREATE_DESCRIPTION_STYLES,
} from "../GroupCreate.styles";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import GroupCreateNumericValue from "./common/GroupCreateNumericValue";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";

export default function GroupCreateTDH({
  tdh,
  setTDH,
}: {
  readonly tdh: ApiCreateGroupDescription["tdh"];
  readonly setTDH: (tdh: ApiCreateGroupDescription["tdh"]) => void;
}) {
  const locale = useBrowserLocale();
  const legacy =
    (tdh.min !== null || tdh.max !== null) &&
    tdh.inclusion_strategy !== ApiGroupTdhInclusionStrategy.Tdh;
  const panel = useRef<HTMLDivElement>(null);
  const wasLegacy = useRef(legacy);
  useEffect(() => {
    if (wasLegacy.current && !legacy) {
      focusWithinGroupEditor(panel.current?.querySelector("input") ?? null);
    }
    wasLegacy.current = legacy;
  }, [legacy]);
  const saveLimit = (min: number | null) =>
    setTDH({
      ...tdh,
      min,
      inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
    });
  return (
    <div ref={panel} className={GROUP_CREATE_PANEL_STYLES}>
      <div className="tw-mb-4">
        <p className={GROUP_CREATE_TITLE_STYLES}>
          {t(locale, "network.groupFilter.tdh")}
        </p>
        <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
          {t(locale, "network.groupFilter.tdhDescription")}
        </p>
      </div>
      {legacy ? (
        <div className="tw-flex tw-flex-col tw-items-start tw-gap-2">
          <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
            {t(locale, "network.groupFilter.confirmLimit")}
          </p>
          <bdi dir="ltr">
            {tdh.min !== null && <>{formatInteger(locale, tdh.min)} ≤ </>}
            {t(locale, "network.groupFilter.tdh")}
            {tdh.max !== null && <> ≤ {formatInteger(locale, tdh.max)}</>}
          </bdi>
          <button
            type="button"
            className="tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-px-3 tw-py-1.5 tw-text-sm tw-font-medium tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-bg-iron-700"
            onClick={() => saveLimit(tdh.min)}
          >
            {t(locale, "network.groupFilter.countTdh")}
          </button>
        </div>
      ) : (
        <GroupCreateNumericValue
          value={tdh.min}
          label={t(locale, "network.groupFilter.minimumTdh")}
          labelId="floating_tdh"
          setValue={saveLimit}
        />
      )}
    </div>
  );
}
