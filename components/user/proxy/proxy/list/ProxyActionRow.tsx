"use client";

import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useState, type JSX } from "react";
import ProxyActionRowDataMode from "./ProxyActionRowDataMode";
import CommonChangeAnimation from "@/components/utils/animation/CommonChangeAnimation";
import ProfileProxyCreditEdit from "../action/utils/credit/ProfileProxyCreditEdit";
import ProfileProxyEndTimeEdit from "../action/utils/time/ProfileProxyEndTimeEdit";

export enum PROXY_ACTION_ROW_VIEW_MODE {
  DATA = "DATA",
  CREDIT_EDIT = "CREDIT_EDIT",
  END_TIME_EDIT = "END_TIME_EDIT",
}

export default function ProxyActionRow({
  action,
  profileProxy,
  profile,
  isSelf,
}: {
  readonly action: ApiProfileProxyAction;
  readonly profileProxy: ApiProfileProxy;
  readonly profile: ApiIdentity;
  readonly isSelf: boolean;
}) {
  const [viewMode, setViewMode] = useState(PROXY_ACTION_ROW_VIEW_MODE.DATA);

  const components: Record<PROXY_ACTION_ROW_VIEW_MODE, JSX.Element> = {
    [PROXY_ACTION_ROW_VIEW_MODE.DATA]: (
      <ProxyActionRowDataMode
        action={action}
        profileProxy={profileProxy}
        profile={profile}
        isSelf={isSelf}
        setViewMode={setViewMode}
      />
    ),
    [PROXY_ACTION_ROW_VIEW_MODE.CREDIT_EDIT]: (
      <ProfileProxyCreditEdit
        profileProxy={profileProxy}
        profileProxyAction={action}
        setViewMode={() => setViewMode(PROXY_ACTION_ROW_VIEW_MODE.DATA)}
      />
    ),
    [PROXY_ACTION_ROW_VIEW_MODE.END_TIME_EDIT]: (
      <ProfileProxyEndTimeEdit
        profileProxy={profileProxy}
        profileProxyAction={action}
        setViewMode={() => setViewMode(PROXY_ACTION_ROW_VIEW_MODE.DATA)}
      />
    ),
  };

  return (
    <div className="tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] last:tw-border-b-0">
      <CommonChangeAnimation key={action.id}>
        {components[viewMode]}
      </CommonChangeAnimation>
    </div>
  );
}
