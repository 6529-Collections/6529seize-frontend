"use client";

import { useState, type JSX, type MouseEventHandler } from "react";
import type { CreateProxyAction } from "@/entities/IProxy";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import ProxyCreateActionConfigAllocateCic from "./ProxyCreateActionConfigAllocateCic";
import ProxyCreateActionConfigAllocateRep from "./ProxyCreateActionConfigAllocateRep";
import ProxyCreateActionConfigCreateDropToWave from "./ProxyCreateActionConfigCreateDropToWave";
import ProxyCreateActionConfigCreateWave from "./ProxyCreateActionConfigCreateWave";
import ProxyCreateActionConfigPublishCms from "./ProxyCreateActionConfigPublishCms";
import ProxyCreateActionConfigRateWaveDrop from "./ProxyCreateActionConfigRateWaveDrop";
import ProxyCreateActionConfigReadWave from "./ProxyCreateActionConfigReadWave";
import CommonTimeSelect from "@/components/utils/time/CommonTimeSelect";
import { useTimeSelection } from "@/components/utils/time/useTimeSelection";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import ProxyCreateActionConfigEndTimeSwitch from "./ProxyCreateActionConfigEndTimeSwitch";
import { PROXY_CREATE_CONFIG_ROW } from "./proxyCreateConfigStyles";

export default function ProxyCreateActionConfig({
  selectedActionType,
  submitting,
  onSubmit,
  onCancel,
  inSheet = false,
  timeMode,
  onTimeModeChange,
  onTimeModeClick,
}: {
  readonly selectedActionType: ApiProfileProxyActionType;
  readonly submitting: boolean;
  readonly onSubmit: (action: CreateProxyAction) => void;
  readonly onCancel: () => void;
  readonly inSheet?: boolean | undefined;
  readonly timeMode?: TimeMode | undefined;
  readonly onTimeModeChange?: ((mode: TimeMode) => void) | undefined;
  readonly onTimeModeClick?: MouseEventHandler<HTMLButtonElement> | undefined;
}) {
  const locale = useBrowserLocale();
  const [isEndTimeDisabled, setIsEndTimeDisabled] = useState<boolean>(true);
  const [savedEndTime, setSavedEndTime] = useState<number | null>(null);
  const { input, reset } = useTimeSelection(null, timeMode, onTimeModeChange);
  const endTime = isEndTimeDisabled ? null : input.expiryMillis;

  const submit = async (action: CreateProxyAction) => {
    if (isEndTimeDisabled) {
      onSubmit({
        ...action,
        end_time: null,
      });
      return;
    }
    onSubmit(action);
  };

  const components: Record<ApiProfileProxyActionType, JSX.Element> = {
    [ApiProfileProxyActionType.AllocateRep]: (
      <ProxyCreateActionConfigAllocateRep
        endTime={endTime}
        submitting={submitting}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.AllocateCic]: (
      <ProxyCreateActionConfigAllocateCic
        endTime={endTime}
        submitting={submitting}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.CreateWave]: (
      <ProxyCreateActionConfigCreateWave
        endTime={endTime}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.ReadWave]: (
      <ProxyCreateActionConfigReadWave
        endTime={endTime}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.CreateDropToWave]: (
      <ProxyCreateActionConfigCreateDropToWave
        endTime={endTime}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.RateWaveDrop]: (
      <ProxyCreateActionConfigRateWaveDrop
        endTime={endTime}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
    [ApiProfileProxyActionType.PublishCms]: (
      <ProxyCreateActionConfigPublishCms
        endTime={endTime}
        onSubmit={submit}
        onCancel={onCancel}
      />
    ),
  };
  return (
    <div
      data-proxy-config=""
      data-sheet={inSheet ? "" : undefined}
      className="tw-group/proxy-config motion-safe:tw-animate-in motion-safe:tw-fade-in motion-safe:tw-duration-150"
    >
      {!inSheet && (
        <p className="tw-mb-2 tw-mt-0 tw-text-[11px] tw-font-medium tw-uppercase tw-leading-4 tw-tracking-wider tw-text-iron-500">
          {t(locale, `user.proxy.action.${selectedActionType}`)}
        </p>
      )}
      <div
        className={
          inSheet
            ? "tw-flex tw-flex-col"
            : "tw-flex tw-flex-col tw-rounded-xl tw-bg-iron-950"
        }
      >
        <ProxyCreateActionConfigEndTimeSwitch
          isActive={isEndTimeDisabled}
          setIsActive={(disabled) => {
            setIsEndTimeDisabled(disabled);
            if (disabled) {
              setSavedEndTime(input.expiryMillis);
              input.onTimeModeChange(TimeMode.HOURS);
            } else {
              reset(savedEndTime);
            }
          }}
        />
        {!isEndTimeDisabled && (
          <div
            className={`${PROXY_CREATE_CONFIG_ROW} tw-flex-wrap tw-py-3 [&]:tw-items-start`}
          >
            <span className="tw-whitespace-nowrap tw-text-[15px] tw-font-medium tw-leading-[44px] tw-text-iron-100">
              {t(locale, "user.proxy.endTime")}
            </span>
            <CommonTimeSelect
              layout="row"
              {...input}
              disabled={isEndTimeDisabled}
              onTimeModeClick={onTimeModeClick}
            />
          </div>
        )}
        {components[selectedActionType]}
      </div>
    </div>
  );
}
