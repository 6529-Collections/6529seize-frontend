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
  const [proxyType, setProxyType] = useState<ProfileProxyListType>(
    ProfileProxyListType.ALL
  );
  // Every action this form offers gives REP or NIC, which move to the
  // 6529 Network at the freeze.
  const identityEditingPaused = useIdentityEditingPaused();

  return (
    <div className="tailwind-scope tw-space-y-6">
      <div className="tw-mt-4 tw-flex tw-w-full tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-4 tw-gap-y-3 sm:tw-mt-6">
        <ProxyListFilters selected={proxyType} setSelected={setProxyType} />
        {isSelf && !identityEditingPaused && (
          <CommonAnimationOpacity elementClasses="tw-ml-auto tw-shrink-0">
            <Button
              variant="primary"
              size="md"
              onClick={() => onModeChange(ProxyMode.CREATE)}
            >
              <svg
                className="-tw-ml-1 tw-h-5 tw-w-5"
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
              <span>Assign Proxy</span>
            </Button>
          </CommonAnimationOpacity>
        )}
      </div>
      {[ProfileProxyListType.ALL, ProfileProxyListType.RECEIVED].includes(
        proxyType
      ) && (
        <div>
          <p className="tw-mb-0 tw-mt-8 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50">
            Received proxies
          </p>
          <p className="tw-mb-3.5 tw-mt-0.5 tw-text-[13px] tw-leading-[18px] tw-text-iron-400">
            Profiles that let you act for them
          </p>
          <div className="tw-flex tw-flex-col tw-gap-4">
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
                {loading ? "Loading proxies..." : "No received proxies"}
              </div>
            )}
          </div>
        </div>
      )}
      {[ProfileProxyListType.ALL, ProfileProxyListType.GRANTED].includes(
        proxyType
      ) && (
        <div>
          <p className="tw-mb-0 tw-mt-8 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50">
            Granted proxies
          </p>
          <p className="tw-mb-3.5 tw-mt-0.5 tw-text-[13px] tw-leading-[18px] tw-text-iron-400">
            Profiles you let act for you
          </p>
          <div className="tw-flex tw-flex-col tw-gap-4">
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
                {loading ? "Loading proxies..." : "No granted proxies"}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
