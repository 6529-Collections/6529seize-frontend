"use client";

import { useId } from "react";
import { useDeviceSecurityState } from "@/components/device-signing/DeviceSecurityStatus";
import {
  getDeviceSetupScope,
  getDeviceSetupTitleKey,
  openDeviceSetup,
} from "@/components/device-signing/deviceSetup";
import { useE2eeUpgradeCount } from "@/components/e2ee/useE2eeUpgrade";
import Button from "@/components/utils/button/Button";
import { useE2ee } from "@/hooks/e2ee/useE2ee";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/devices-security";
import type { SecurityDevice } from "./classifyDevices";
import { DeviceActions, type DeviceActionProps } from "./DeviceActions";
import { SecurityActions } from "./SecurityActions";
import {
  DeviceMeta,
  PermissionChips,
  PlatformIcon,
  WRAPPING_BUTTON,
} from "./DeviceParts";

/** "Turn on …" for whichever permission this browser is missing. */
function TurnOnMissing() {
  const locale = useBrowserLocale();
  const { proof, canEnableEncryption } = useDeviceSecurityState();
  const { engine } = useE2ee();
  const upgrading = useE2eeUpgradeCount(engine) !== null;
  const scope = getDeviceSetupScope(proof, canEnableEncryption);
  if (!scope) {
    return null;
  }
  return (
    <Button
      variant="secondary"
      size="sm"
      className={`${WRAPPING_BUTTON} !tw-basis-full [overflow-wrap:anywhere] @[42rem]/preferences:!tw-basis-auto`}
      onClick={() => openDeviceSetup(scope)}
    >
      {t(locale, getDeviceSetupTitleKey(scope, upgrading))}
    </Button>
  );
}

export function ThisDeviceCard({
  device,
  ...actions
}: DeviceActionProps & { readonly device: SecurityDevice | null }) {
  const locale = useBrowserLocale();
  const titleId = useId();

  if (!device) {
    return (
      <section
        aria-label={t(locale, "devicesSecurity.thisDevice.label")}
        className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4"
      >
        <p className="tw-m-0 tw-flex-1 tw-basis-52 tw-text-sm tw-text-iron-300">
          {t(locale, "devicesSecurity.thisDevice.none")}
        </p>
        <SecurityActions>
          <TurnOnMissing />
        </SecurityActions>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className="tw-flex tw-min-w-0 tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-primary-500/30 tw-bg-iron-950 tw-p-4"
    >
      <PlatformIcon platform={device.platform} />
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-2">
        <div className="tw-flex tw-items-start tw-justify-between tw-gap-2">
          <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2">
            <h3
              id={titleId}
              className="tw-m-0 tw-min-w-0 tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50"
            >
              {device.label}
            </h3>
            <span className="tw-rounded-full tw-bg-primary-500/15 tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-primary-300">
              {t(locale, "e2ee.devices.thisDevice")}
            </span>
          </div>
          <DeviceActions device={device} {...actions} />
        </div>
        <PermissionChips locale={locale} device={device} />
        <DeviceMeta locale={locale} device={device} showWallet />
        <SecurityActions>
          <TurnOnMissing />
        </SecurityActions>
      </div>
    </section>
  );
}
