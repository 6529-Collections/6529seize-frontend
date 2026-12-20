"use client";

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
import RepCategorySearch, {
  RepCategorySearchSize,
} from "@/components/utils/input/rep-category/RepCategorySearch";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { useState } from "react";
import PositiveOnlyToggle from "./rep/PositiveOnlyToggle";
import { useNetworkGroup } from "@/components/groups/assignment/networkGroupContext";

export default function GroupCreateRep({
  rep,
  setRep,
}: {
  readonly rep: ApiCreateGroupDescription["rep"];
  readonly setRep: (rep: ApiCreateGroupDescription["rep"]) => void;
}) {
  const locale = useBrowserLocale();
  const [positiveOnly, setPositiveOnly] = useState(false);
  // A group on the 6529 Network counts REP received, so the giver stays
  // the giver: no choice of direction. REP given, loaded from 6529.io,
  // keeps the choice shown so it can be changed.
  const networkGroup = useNetworkGroup();
  const givenSet =
    Boolean(rep.user_identity) &&
    rep.direction === ApiGroupFilterDirection.Sent;
  const showDirection = !networkGroup || givenSet;

  const IDENTITY_LABEL: Record<ApiGroupFilterDirection, string> = {
    [ApiGroupFilterDirection.Received]: t(locale, "groupCriteria.fromIdentity"),
    [ApiGroupFilterDirection.Sent]: t(locale, "groupCriteria.toIdentity"),
  };

  const identityLabel = rep.direction
    ? IDENTITY_LABEL[rep.direction]
    : t(locale, "user.profile.tabs.identity");
  return (
    <div className={GROUP_CREATE_PANEL_STYLES}>
      <div className="tw-flex tw-flex-col tw-space-y-4">
        <div className="tw-flex tw-flex-col">
          <div className="tw-mb-4 tw-flex tw-items-center tw-justify-between">
            <div>
              <p className={GROUP_CREATE_TITLE_STYLES}>Rep</p>
              <p className={GROUP_CREATE_DESCRIPTION_STYLES}>
                {t(locale, "groupCriteria.rep.setDetails")}
              </p>
            </div>
            <PositiveOnlyToggle
              positiveOnly={positiveOnly}
              setPositiveOnly={setPositiveOnly}
            />
          </div>
          {networkGroup && givenSet && (
            <p className={`tw-mb-4 ${GROUP_CREATE_DESCRIPTION_STYLES}`}>
              {t(locale, "groupCriteria.rep.receivedOnly", {
                direction: t(locale, "groupCriteria.direction.from", {
                  metric: "Rep",
                }),
              })}
            </p>
          )}
          {showDirection && rep.user_identity && rep.direction !== null && (
            <div className="tw-mb-4">
              <GroupCreateDirection
                direction={rep.direction}
                label="Rep"
                setDirection={(direction) => setRep({ ...rep, direction })}
              />
            </div>
          )}
          <div className="tw-flex tw-flex-col tw-gap-4 lg:tw-gap-5 xl:tw-flex-row">
            <IdentitySearch
              size={IdentitySearchSize.SM}
              identity={rep.user_identity}
              label={identityLabel}
              setIdentity={(identity) =>
                setRep({
                  ...rep,
                  user_identity: identity,
                  ...(networkGroup
                    ? { direction: ApiGroupFilterDirection.Received }
                    : {}),
                })
              }
            />
            <RepCategorySearch
              size={RepCategorySearchSize.SM}
              category={rep.category}
              setCategory={(category) => setRep({ ...rep, category })}
            />
          </div>
          <div className="tw-mt-4 lg:tw-mt-5">
            <GroupCreateNumericValue
              value={rep.min}
              label={t(locale, "groupCriteria.rep.minimumLabel")}
              labelId="floating_rep"
              setValue={(value) => setRep({ ...rep, min: value })}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
