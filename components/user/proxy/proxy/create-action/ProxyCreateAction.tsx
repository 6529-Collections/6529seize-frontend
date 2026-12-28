"use client";

import { useContext, useState } from "react";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import ProxyCreateActionSelectType from "./select-type/ProxyCreateActionSelectType";
import CommonChangeAnimation from "@/components/utils/animation/CommonChangeAnimation";
import type { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfig from "./config/ProxyCreateActionConfig";
import type { CreateProxyAction } from "@/entities/IProxy";
import { useMutation } from "@tanstack/react-query";
import { commonApiPost } from "@/services/api/common-api";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import ProxyTimeModeSheet, {
  useProxyTimeModeSheet,
} from "../ProxyTimeModeSheet";

export default function ProxyCreateAction({
  profileProxy,
  onActionCreated,
  onCancel,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly onActionCreated: () => void;
  readonly onCancel?: (() => void) | undefined;
}) {
  const { setToast, requestAuth } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const { onProfileProxyModify } = useContext(ReactQueryWrapperContext);
  const [config, setConfig] = useState<{
    readonly type: ApiProfileProxyActionType;
    readonly open: boolean;
    readonly inSheet: boolean;
  } | null>(null);
  const [timeMode, setTimeMode] = useState<TimeMode>(TimeMode.HOURS);
  const isMobile = useIsMobileLayoutViewport();
  const selectedActionType = config?.open === true ? config.type : null;
  const isSheetOpen = config?.inSheet === true && config.open;
  const sheetView = useProxyTimeModeSheet(isSheetOpen);

  const selectConfig = (actionType: ApiProfileProxyActionType) => {
    sheetView.reset();
    setTimeMode(TimeMode.HOURS);
    // Keep the same form mounted if the viewport crosses the breakpoint.
    setConfig({ type: actionType, open: true, inSheet: isMobile });
  };
  const closeConfig = () => {
    // Keep the title and fields available to the sheet during its exit animation.
    setConfig((current) =>
      current?.inSheet ? { ...current, open: false } : null
    );
  };
  const finishClosingConfig = () =>
    setConfig((current) => (current?.open === true ? current : null));
  const [submitting, setSubmitting] = useState(false);

  const createProxyActionMutation = useMutation({
    mutationFn: async (action: CreateProxyAction) => {
      return await commonApiPost<CreateProxyAction, ApiProfileProxy>({
        endpoint: `proxies/${profileProxy.id}/actions`,
        body: action,
      });
    },
    onSuccess: () => {
      if (
        !profileProxy.granted_to?.handle ||
        !profileProxy.created_by?.handle
      ) {
        return;
      }
      onProfileProxyModify({
        profileProxyId: profileProxy.id,
      });
      onActionCreated();
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileProxy.createActionFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
  });

  const onSubmit = async (action: CreateProxyAction) => {
    setSubmitting(true);
    try {
      const { success } = await requestAuth();
      if (!success) return;
      await createProxyActionMutation.mutateAsync(action);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <CommonChangeAnimation>
        {selectedActionType === null || isSheetOpen ? (
          <ProxyCreateActionSelectType
            setSelectedActionType={selectConfig}
            currentActions={profileProxy.actions}
            onCancel={onCancel}
          />
        ) : (
          <div>
            <ProxyCreateActionConfig
              selectedActionType={selectedActionType}
              submitting={submitting}
              onSubmit={onSubmit}
              onCancel={closeConfig}
            />
          </div>
        )}
      </CommonChangeAnimation>
      {config?.inSheet === true && (
        <ProxyTimeModeSheet
          isOpen={config.open}
          title={t(locale, `user.proxy.action.${config.type}`)}
          onClose={closeConfig}
          onAfterLeave={finishClosingConfig}
          busy={submitting}
          timeMode={timeMode}
          onTimeModeChange={setTimeMode}
          view={sheetView}
        >
          <ProxyCreateActionConfig
            selectedActionType={config.type}
            submitting={submitting}
            onSubmit={onSubmit}
            onCancel={closeConfig}
            inSheet
            timeMode={timeMode}
            onTimeModeChange={setTimeMode}
            onTimeModeClick={sheetView.openTimeMode}
          />
        </ProxyTimeModeSheet>
      )}
    </div>
  );
}
