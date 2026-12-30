"use client";

import { CARD } from "@/components/user/proxy/proxyStyles";
import { useContext, useState, type JSX } from "react";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import ProxyActions from "../proxy/list/ProxyActions";
import { AuthContext } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import ProxyCreateAction from "../proxy/create-action/ProxyCreateAction";
import CommonChangeAnimation from "@/components/utils/animation/CommonChangeAnimation";
import { PROFILE_PROXY_AVAILABLE_ACTIONS } from "@/entities/IProxy";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { isRatingProxyAction } from "@/lib/identity-move/editGuard";
import Image from "next/image";
import Link from "next/link";
import Button from "@/components/utils/button/Button";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

enum VIEW_TYPE {
  LIST = "LIST",
  CREATE_NEW = "CREATE_NEW",
}

export default function ProxyListItem({
  isSelf,
  profileProxy,
  profile,
}: {
  readonly isSelf: boolean;
  readonly profileProxy: ApiProfileProxy;
  readonly profile: ApiIdentity;
}) {
  const { connectedProfile } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const isGrantor = connectedProfile?.id === profileProxy.created_by.id;

  const [viewType, setViewType] = useState(VIEW_TYPE.LIST);
  const identityEditingPaused = useIdentityEditingPaused();
  const getCanAddNewAction = () => {
    const haveActionsLeftToAdd =
      PROFILE_PROXY_AVAILABLE_ACTIONS.filter(
        (action) =>
          !(identityEditingPaused && isRatingProxyAction(action)) &&
          profileProxy.actions.filter((a) => a.action_type === action)
            .length === 0
      ).length > 0;

    return (
      haveActionsLeftToAdd && isGrantor && isSelf && viewType === VIEW_TYPE.LIST
    );
  };

  const canAddNewAction = getCanAddNewAction();

  const components: Record<VIEW_TYPE, JSX.Element> = {
    [VIEW_TYPE.LIST]: (
      <ProxyActions
        profileProxy={profileProxy}
        profile={profile}
        isSelf={isSelf}
      />
    ),
    [VIEW_TYPE.CREATE_NEW]: (
      <div className="tw-pb-5">
        <ProxyCreateAction
          profileProxy={profileProxy}
          onActionCreated={() => setViewType(VIEW_TYPE.LIST)}
          onCancel={() => setViewType(VIEW_TYPE.LIST)}
        />
      </div>
    ),
  };
  return (
    <div className={CARD}>
      <div className="tw-px-5 tw-pt-5">
        <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2.5 tw-pb-4 @[21rem]/proxy:tw-flex-nowrap">
          <Link
            href={`/${profileProxy.created_by.handle ?? profileProxy.created_by.primary_address}/proxy`}
            className="tw-min-w-0 tw-flex-1 tw-no-underline @[21rem]/proxy:tw-flex-initial"
          >
            <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-2">
              {profileProxy.created_by.pfp ? (
                <Image
                  width={24}
                  height={24}
                  unoptimized
                  src={getScaledImageUri(
                    profileProxy.created_by.pfp,
                    ImageScale.W_AUTO_H_50
                  )}
                  alt=""
                  className="tw-size-6 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-ring-1 tw-ring-inset tw-ring-white/[0.08]"
                />
              ) : (
                <div className="tw-size-6 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-ring-1 tw-ring-inset tw-ring-white/[0.08]"></div>
              )}
              <p className="tw-m-0 tw-min-w-0 tw-flex-auto tw-truncate tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-100 tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-400">
                {profileProxy.created_by.handle ??
                  profileProxy.created_by.primary_address}
              </p>
            </div>
          </Link>
          <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-x-2.5 @[21rem]/proxy:tw-flex-initial">
            <svg
              className="tw-size-3.5 tw-flex-none tw-text-iron-600"
              width="24"
              height="24"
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
            <Link
              href={`/${profileProxy.granted_to.handle ?? profileProxy.granted_to.primary_address}/proxy`}
              className="tw-group tw-min-w-0 tw-no-underline"
            >
              <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-2">
                {profileProxy.granted_to.pfp ? (
                  <Image
                    width={24}
                    height={24}
                    unoptimized
                    src={getScaledImageUri(
                      profileProxy.granted_to.pfp,
                      ImageScale.W_AUTO_H_50
                    )}
                    alt=""
                    className="tw-size-6 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-ring-1 tw-ring-inset tw-ring-white/[0.08]"
                  />
                ) : (
                  <div className="tw-size-6 tw-flex-none tw-rounded-md tw-bg-iron-800 tw-ring-1 tw-ring-inset tw-ring-white/[0.08]"></div>
                )}
                <p className="tw-m-0 tw-min-w-0 tw-flex-auto tw-truncate tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-100 tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-400">
                  {profileProxy.granted_to.handle ??
                    profileProxy.granted_to.primary_address}
                </p>
              </div>
            </Link>
          </div>
          {canAddNewAction && (
            <div className="tw-ml-auto tw-flex tw-w-full tw-flex-none tw-justify-end @[21rem]/proxy:tw-w-auto">
              <Button
                variant="primary"
                size="md"
                className="max-md:tw-h-8 max-md:tw-min-h-0 max-md:tw-gap-1 max-md:tw-px-2.5 max-md:tw-text-xs"
                onClick={() => setViewType(VIEW_TYPE.CREATE_NEW)}
              >
                <svg
                  className="-tw-ml-1 tw-size-5 max-md:tw-size-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M12 5V19M5 12H19"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{t(locale, "user.proxy.add")}</span>
              </Button>
            </div>
          )}
        </div>
        <div>
          <CommonChangeAnimation>{components[viewType]}</CommonChangeAnimation>
        </div>
      </div>
    </div>
  );
}
