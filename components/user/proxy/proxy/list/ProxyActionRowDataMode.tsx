import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  PROFILE_PROXY_ACTION_HAVE_CREDIT,
  PROFILE_PROXY_ACTION_LABELS,
  ProfileProxySide,
} from "@/entities/IProxy";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { getTimeAgo } from "@/helpers/Helpers";
import { getProfileProxyActionStatus } from "@/helpers/profile-proxy.helpers";
import ProxyActionAcceptanceButton from "../action/ProxyActionAcceptanceButton";
import ProfileProxyCredit from "../action/utils/credit/ProfileProxyCredit";
import ProfileProxyCreditSpent from "../action/utils/credit/ProfileProxyCreditSpent";
import ProfileProxyEndTime from "../action/utils/time/ProfileProxyEndTime";
import { PROXY_ACTION_ROW_VIEW_MODE } from "./ProxyActionRow";
import ProxyActionRowStatus from "./ProxyActionRowStatus";

export default function ProxyActionRowDataMode({
  action,
  profileProxy,
  profile,
  isSelf,
  setViewMode,
}: {
  readonly action: ApiProfileProxyAction;
  readonly profileProxy: ApiProfileProxy;
  readonly profile: ApiIdentity;
  readonly isSelf: boolean;
  readonly setViewMode: (mode: PROXY_ACTION_ROW_VIEW_MODE) => void;
}) {
  const grantorStatus = getProfileProxyActionStatus({
    action,
    side: ProfileProxySide.GRANTED,
  });
  const receiverStatus = getProfileProxyActionStatus({
    action,
    side: ProfileProxySide.RECEIVED,
  });

  return (
    <div
      data-proxy-action-row
      className="tw-relative tw-flex tw-w-full tw-flex-col tw-gap-y-2 tw-p-4 md:tw-gap-y-1 md:tw-px-5"
    >
      <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-3">
        <p className="tw-m-0 tw-min-w-0 tw-text-[15px] tw-font-medium tw-leading-5 tw-text-iron-50">
          {PROFILE_PROXY_ACTION_LABELS[action.action_type]}
        </p>
        {isSelf && (
          <div className="tw-ml-auto tw-shrink-0">
            <ProxyActionAcceptanceButton
              action={action}
              profile={profile}
              profileProxy={profileProxy}
            />
          </div>
        )}
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-1">
        <div className="tw-flex tw-basis-full tw-items-center tw-gap-x-2 md:tw-basis-auto">
          <ProxyActionRowStatus
            status={grantorStatus}
            statusOwnerProfile={profileProxy.created_by}
            side={ProfileProxySide.GRANTED}
          />
          <svg
            className="tw-size-3 tw-flex-none tw-text-iron-600"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M4 12H20M20 12L14 6M20 12L14 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <ProxyActionRowStatus
            status={receiverStatus}
            statusOwnerProfile={profileProxy.granted_to}
            side={ProfileProxySide.RECEIVED}
          />
        </div>
        {PROFILE_PROXY_ACTION_HAVE_CREDIT[action.action_type] && (
          <>
            <ProfileProxyCredit
              profileProxy={profileProxy}
              profileProxyAction={action}
              onCreditEdit={() =>
                setViewMode(PROXY_ACTION_ROW_VIEW_MODE.CREDIT_EDIT)
              }
            />
            <ProfileProxyCreditSpent profileProxyAction={action} />
          </>
        )}
        <p className="tw-m-0 tw-flex tw-items-center tw-space-x-1 tw-whitespace-nowrap tw-text-[13px] tw-font-normal tw-tabular-nums tw-leading-5 tw-text-iron-500">
          <span>Start:</span>
          <span className="tw-font-normal tw-text-iron-300">
            {getTimeAgo(action.start_time)}
          </span>
        </p>
        <div className="tw-flex tw-items-center tw-space-x-1">
          <span className="tw-text-[13px] tw-font-normal tw-leading-5 tw-text-iron-500">
            End:
          </span>
          <ProfileProxyEndTime
            profileProxy={profileProxy}
            profileProxyAction={action}
            onEndTimeEdit={() =>
              setViewMode(PROXY_ACTION_ROW_VIEW_MODE.END_TIME_EDIT)
            }
          />
        </div>
      </div>
    </div>
  );
}
