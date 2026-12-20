"use client";

import { useContext, useState } from "react";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import CommonTimeSelect from "@/components/utils/time/CommonTimeSelect";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMutation } from "@tanstack/react-query";
import { commonApiPut } from "@/services/api/common-api";
import { getToastErrorDetails } from "@/helpers/toast.helpers";

import ProxyCreateActionConfigEndTimeSwitch from "@/components/user/proxy/proxy/create-action/config/ProxyCreateActionConfigEndTimeSwitch";
import { Time } from "@/helpers/time";
import Button from "@/components/utils/button/Button";
import type { ApiUpdateProxyActionRequest } from "@/generated/models/ApiUpdateProxyActionRequest";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import ProxyTimeModeSheet, {
  useProxyTimeModeSheet,
} from "../../../ProxyTimeModeSheet";

export default function ProfileProxyEndTimeEdit({
  profileProxy,
  profileProxyAction,
  setViewMode,
  sheet,
}: {
  readonly profileProxy: ApiProfileProxy;
  readonly profileProxyAction: ApiProfileProxyAction;
  readonly setViewMode: () => void;
  readonly sheet?:
    | {
        readonly isOpen: boolean;
        readonly onAfterLeave: () => void;
      }
    | undefined;
}) {
  const { requestAuth, setToast } = useContext(AuthContext);
  const locale = useBrowserLocale();
  const { onProfileProxyModify } = useContext(ReactQueryWrapperContext);
  const [isEndTimeDisabled, setIsEndTimeDisabled] = useState<boolean>(
    !profileProxyAction.end_time
  );
  const [endTime, setEndTime] = useState<number | null>(
    profileProxyAction.end_time
  );

  const isChangedAndValid =
    profileProxyAction.end_time !== (isEndTimeDisabled ? null : endTime) &&
    (isEndTimeDisabled ||
      (endTime !== null && endTime >= Time.currentMillis()));

  const [submitting, setSubmitting] = useState(false);
  const [timeMode, setTimeMode] = useState(TimeMode.HOURS);
  const sheetView = useProxyTimeModeSheet(sheet?.isOpen === true);
  const profileProxyActionCreditMutation = useMutation({
    mutationFn: async (body: ApiUpdateProxyActionRequest) => {
      return await commonApiPut<
        ApiUpdateProxyActionRequest,
        ApiProfileProxyAction
      >({
        endpoint: `proxies/${profileProxy.id}/actions/${profileProxyAction.id}`,
        body,
      });
    },
    onSuccess: () => {
      onProfileProxyModify({
        profileProxyId: profileProxy.id,
      });
      setToast({
        message: t(locale, "profileProxy.endTimeUpdated"),
        type: "success",
      });
      setViewMode();
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileProxy.updateEndTimeFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
  });

  const onSubmit = async () => {
    if (!endTime && !isEndTimeDisabled) {
      return;
    }
    setSubmitting(true);
    try {
      const { success } = await requestAuth();
      if (!success) return;
      await profileProxyActionCreditMutation.mutateAsync({
        end_time: isEndTimeDisabled ? null : endTime,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const actionName = t(
    locale,
    `user.proxy.action.${profileProxyAction.action_type}`
  );
  const endTimeSwitch = (
    <ProxyCreateActionConfigEndTimeSwitch
      isActive={isEndTimeDisabled}
      setIsActive={(disabled) => {
        setIsEndTimeDisabled(disabled);
        if (disabled) setTimeMode(TimeMode.HOURS);
      }}
    />
  );
  const timeSelect = (
    <CommonTimeSelect
      currentTime={profileProxyAction.end_time}
      onMillis={setEndTime}
      disabled={isEndTimeDisabled}
      inline={true}
      size="sm"
      layout={sheet ? "row" : undefined}
      timeMode={sheet ? timeMode : undefined}
      onTimeModeClick={sheet ? sheetView.openTimeMode : undefined}
    />
  );
  const buttonClassName = sheet
    ? "tw-h-11 tw-w-full"
    : "tw-w-full sm:tw-w-auto";
  const buttons = (
    <div
      className={
        sheet
          ? "tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-3"
          : "tw-mt-4 tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-mt-0 sm:tw-flex sm:tw-justify-start"
      }
    >
      <Button
        variant="secondary"
        size={sheet ? "md" : "sm"}
        onClick={setViewMode}
        disabled={submitting}
        className={buttonClassName}
      >
        {t(locale, "user.proxy.cancel")}
      </Button>
      <Button
        variant="primary"
        size={sheet ? "md" : "sm"}
        onClick={onSubmit}
        disabled={!isChangedAndValid || submitting}
        loading={submitting}
        className={buttonClassName}
      >
        {t(locale, "user.proxy.update")}
      </Button>
    </div>
  );

  if (sheet) {
    return (
      <ProxyTimeModeSheet
        isOpen={sheet.isOpen}
        title={actionName}
        onClose={setViewMode}
        onAfterLeave={sheet.onAfterLeave}
        busy={submitting}
        timeMode={timeMode}
        onTimeModeChange={setTimeMode}
        view={sheetView}
      >
        <div className="tw-px-4 supports-[-webkit-touch-callout:none]:[[data-mobile-dialog-keyboard-visible=true]_&]:tw-pb-14">
          <div
            data-proxy-config=""
            className="tw-group/proxy-config tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.06] [&>div]:!tw-px-0"
          >
            {endTimeSwitch}
          </div>
          {!isEndTimeDisabled && (
            <div className="tw-flex tw-items-start tw-justify-between tw-gap-3 tw-pt-3">
              <span className="tw-whitespace-nowrap tw-text-[15px] tw-font-medium tw-leading-[44px] tw-text-iron-100">
                {t(locale, "user.proxy.endTime")}
              </span>
              {timeSelect}
            </div>
          )}
          {buttons}
        </div>
      </ProxyTimeModeSheet>
    );
  }

  return (
    <div className="tw-mx-4 tw-my-3 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-ring-1 tw-ring-inset tw-ring-white/[0.08] md:tw-mx-5 md:tw-px-4 md:tw-py-3.5">
      <p className="tw-m-0 tw-mb-3 tw-text-[15px] tw-font-medium tw-leading-[22px] tw-text-iron-50">
        {actionName}
      </p>
      <div className="tw-px-0">
        <div className="tw-flex tw-w-full tw-flex-col tw-gap-x-3 sm:tw-gap-y-4 xl:tw-flex-row xl:tw-items-center xl:tw-justify-between">
          <div className="tw-flex tw-h-full tw-w-full tw-flex-col tw-items-center tw-gap-x-4 tw-gap-y-3 xl:tw-flex-row">
            <div className="tw-w-full xl:tw-w-auto">{endTimeSwitch}</div>
            {!isEndTimeDisabled && timeSelect}
          </div>
          {buttons}
        </div>
      </div>
    </div>
  );
}
