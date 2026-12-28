import { LINE } from "@/components/user/proxy/proxyStyles";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  PROFILE_PROXY_ACTION_HAVE_CREDIT,
  ProfileProxyActionStatus,
  ProfileProxySide,
} from "@/entities/IProxy";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { getTimeAgo } from "@/helpers/Helpers";
import { getProfileProxyActionStatus } from "@/helpers/profile-proxy.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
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
  const locale = useBrowserLocale();
  const grantorStatus = getProfileProxyActionStatus({
    action,
    side: ProfileProxySide.GRANTED,
  });
  const receiverStatus = getProfileProxyActionStatus({
    action,
    side: ProfileProxySide.RECEIVED,
  });
  const isInactive =
    grantorStatus === ProfileProxyActionStatus.REVOKED ||
    receiverStatus === ProfileProxyActionStatus.REJECTED;

  return (
    <div
      data-proxy-action-row
      className={`${LINE} tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-8 tw-gap-y-2.5 tw-py-4 @2xl/proxy:tw-grid-cols-[minmax(0,20rem)_minmax(0,1fr)_auto]`}
    >
      <p
        className={`tw-m-0 tw-min-w-0 tw-text-sm tw-font-medium tw-leading-5 [overflow-wrap:anywhere] ${isInactive ? "tw-text-iron-400" : "tw-text-iron-100"}`}
      >
        {t(locale, `user.proxy.action.${action.action_type}`)}
      </p>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-1 tw-text-meta tw-leading-5">
        <div className="tw-inline-flex tw-w-full tw-flex-wrap tw-items-center tw-gap-2 @2xl/proxy:tw-w-auto @2xl/proxy:tw-min-w-[12.5rem]">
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
          <span className="tw-sr-only">
            {t(locale, "user.proxy.statusDirection")}
          </span>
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
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-1 @[68rem]/proxy:tw-min-w-[9rem]">
          <span className="tw-text-iron-400">
            {t(locale, "user.proxy.start")}
          </span>
          <span className="tw-text-iron-200">
            {getTimeAgo(action.start_time, locale)}
          </span>
        </p>
        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-1">
          <span className="tw-text-iron-400">
            {t(locale, "user.proxy.end")}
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
      {isSelf && (
        <div className="tw-flex tw-flex-wrap tw-gap-2 @2xl/proxy:tw-justify-end">
          <ProxyActionAcceptanceButton
            action={action}
            profile={profile}
            profileProxy={profileProxy}
          />
        </div>
      )}
    </div>
  );
}
