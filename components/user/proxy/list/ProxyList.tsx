"use client";

import { ProxyMode } from "../UserPageProxy";
import { useState } from "react";
import dynamic from "next/dynamic";
import CommonAnimationOpacity from "@/components/utils/animation/CommonAnimationOpacity";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import ProxyListItem from "./ProxyListItem";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import Button from "@/components/utils/button/Button";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

export enum ProfileProxyListType {
  ALL = "ALL",
  RECEIVED = "RECEIVED",
  GRANTED = "GRANTED",
}

const ProxyListFilters = dynamic(() => import("./filters/ProxyListFilters"), {
  ssr: false,
});

export default function ProxyList({
  onModeChange,
  receivedProfileProxies,
  grantedProfileProxies,
  isSelf,
  profile,
  loading,
}: {
  readonly onModeChange: (mode: ProxyMode) => void;
  readonly receivedProfileProxies: ApiProfileProxy[];
  readonly grantedProfileProxies: ApiProfileProxy[];
  readonly isSelf: boolean;
  readonly profile: ApiIdentity;
  readonly loading: boolean;
}) {
  const locale = useBrowserLocale();
  const [proxyType, setProxyType] = useState<ProfileProxyListType>(
    ProfileProxyListType.ALL
  );
  // Every action this form offers gives REP or NIC, which move to the
  // 6529 Network at the freeze.
  const identityEditingPaused = useIdentityEditingPaused();
  const isPhone = useMediaQuery("(max-width: 767px)");

  return (
    <div className="tailwind-scope tw-space-y-6">
      <div className="tw-mt-4 tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 sm:tw-mt-6">
        <ProxyListFilters selected={proxyType} setSelected={setProxyType} />
        {isSelf && !identityEditingPaused && (
          <CommonAnimationOpacity elementClasses="tw-ml-auto tw-shrink-0">
            <Button
              variant="primary"
              size={isPhone ? "sm" : "md"}
              className={
                isPhone
                  ? "tw-h-[38px] tw-gap-1.5 max-[375px]:tw-px-2"
                  : undefined
              }
              onClick={() => onModeChange(ProxyMode.CREATE)}
            >
              <svg
                className="-tw-ml-0.5 tw-size-4"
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
              <span>{t(locale, "user.proxy.assign")}</span>
            </Button>
          </CommonAnimationOpacity>
        )}
      </div>
      {[ProfileProxyListType.ALL, ProfileProxyListType.RECEIVED].includes(
        proxyType
      ) && (
        <div>
          <p className="tw-m-0 tw-mb-5 tw-mt-8 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "user.proxy.received")}
          </p>
          <div className="tw-flex tw-flex-col tw-gap-7">
            {receivedProfileProxies.length ? (
              receivedProfileProxies.map((profileProxy) => (
                <ProxyListItem
                  key={profileProxy.id}
                  profileProxy={profileProxy}
                  isSelf={isSelf}
                  profile={profile}
                />
              ))
            ) : (
              <div className="tw-py-4 tw-text-sm tw-italic tw-text-iron-500">
                {t(
                  locale,
                  loading ? "user.proxy.loading" : "user.proxy.noReceived"
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {[ProfileProxyListType.ALL, ProfileProxyListType.GRANTED].includes(
        proxyType
      ) && (
        <div>
          <p className="tw-m-0 tw-mb-5 tw-mt-12 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "user.proxy.granted")}
          </p>
          <div className="tw-flex tw-flex-col tw-gap-7">
            {grantedProfileProxies.length ? (
              grantedProfileProxies.map((profileProxy) => (
                <ProxyListItem
                  key={profileProxy.id}
                  profileProxy={profileProxy}
                  isSelf={isSelf}
                  profile={profile}
                />
              ))
            ) : (
              <div className="tw-py-4 tw-text-sm tw-italic tw-text-iron-500">
                {t(
                  locale,
                  loading ? "user.proxy.loading" : "user.proxy.noGranted"
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
