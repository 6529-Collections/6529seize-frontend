"use client";

import { ProxyMode } from "../UserPageProxy";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import ProxyCreateTargetSearch from "./target/ProxyCreateTargetSearch";
import { useMutation } from "@tanstack/react-query";
import type { ApiCreateNewProfileProxy } from "@/generated/models/ApiCreateNewProfileProxy";
import { commonApiPost } from "@/services/api/common-api";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import { useContext, useState } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import ProxyCreateAction from "../proxy/create-action/ProxyCreateAction";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import IconButton from "@/components/utils/button/IconButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";

export default function ProxyCreate({
  profileProxies,
  onModeChange,
}: {
  readonly profileProxies: ApiProfileProxy[];
  readonly onModeChange: (mode: ProxyMode) => void;
}) {
  const { requestAuth, setToast } = useContext(AuthContext);
  const { setProfileProxy, onProfileProxyModify } = useContext(
    ReactQueryWrapperContext
  );
  const locale = useBrowserLocale();
  const [submitting, setSubmitting] = useState(false);
  const [newProfileProxy, setNewProfileProxy] =
    useState<ApiProfileProxy | null>(null);

  const createProxyMutation = useMutation({
    mutationFn: async (body: ApiCreateNewProfileProxy) => {
      return await commonApiPost<ApiCreateNewProfileProxy, ApiProfileProxy>({
        endpoint: `proxies`,
        body,
      });
    },
    onSuccess: (result) => {
      setNewProfileProxy(result);
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileProxy.createProxyFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
    onSettled: () => {
      setSubmitting(false);
    },
  });

  const alreadyProxied = (
    target: CommunityMemberMinimal
  ): ApiProfileProxy | null =>
    profileProxies?.find(
      (proxy) =>
        proxy.granted_to.handle?.toLowerCase() === target.handle?.toLowerCase()
    ) ?? null;

  const onTargetSelect = async (target: CommunityMemberMinimal | null) => {
    if (!target?.profile_id) {
      setNewProfileProxy(null);
      return;
    }
    const existingProxy = alreadyProxied(target);
    if (existingProxy) {
      setNewProfileProxy(existingProxy);
      return;
    }
    setSubmitting(true);
    const { success } = await requestAuth();
    if (!success) {
      setSubmitting(false);
      return;
    }
    await createProxyMutation.mutateAsync({ target_id: target.profile_id });
  };

  const onActionCreated = () => {
    if (
      !newProfileProxy?.granted_to?.handle ||
      !newProfileProxy?.created_by?.handle
    ) {
      return;
    }
    setProfileProxy(newProfileProxy);
    onProfileProxyModify({
      profileProxyId: newProfileProxy.id,
    });
    onModeChange(ProxyMode.LIST);
  };

  return (
    <div className="tailwind-scope tw-mt-1 lg:tw-max-w-[560px]">
      <div className="tw-mb-6 tw-flex tw-items-center tw-gap-1.5">
        <IconButton
          onClick={() => onModeChange(ProxyMode.LIST)}
          disabled={submitting}
          size={36}
          variant="ghost"
          shape="rounded"
          aria-label={t(locale, "common.back")}
          className="-tw-ml-2"
        >
          <svg
            className="tw-size-5"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M20 12H4M4 12L10 18M4 12L10 6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            ></path>
          </svg>
        </IconButton>
        <h2 className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-100">
          {t(locale, "user.proxy.assign")}
        </h2>
      </div>
      <ProxyCreateTargetSearch
        profileProxy={newProfileProxy}
        loading={submitting}
        onTargetSelect={onTargetSelect}
      />
      <div className="tw-mt-7">
        {newProfileProxy && (
          <ProxyCreateAction
            profileProxy={newProfileProxy}
            onActionCreated={onActionCreated}
          />
        )}
      </div>
    </div>
  );
}
