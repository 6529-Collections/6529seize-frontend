import type { ReactNode } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import type { SecurityDevice } from "./classifyDevices";
import { SecurityActions } from "./SecurityActions";

export interface DeviceActionProps {
  readonly canRevoke: boolean;
  readonly canRename: boolean;
  readonly onRevoke: (device: SecurityDevice) => void;
  readonly onRename: (device: SecurityDevice) => void;
}

export function DeviceActions({
  device,
  canRename,
  canRevoke,
  onRename,
  onRevoke,
  children,
}: DeviceActionProps & {
  readonly device: SecurityDevice;
  readonly children?: ReactNode;
}) {
  const locale = useBrowserLocale();
  return (
    <SecurityActions>
      {children}
      {canRename ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={
            device.isThisDevice
              ? t(locale, "devicesSecurity.thisDevice.renameTitle")
              : t(locale, "devicesSecurity.rename.title", {
                  label: device.label,
                })
          }
          onClick={() => onRename(device)}
        >
          {t(locale, "devicesSecurity.thisDevice.rename")}
        </Button>
      ) : null}
      {canRevoke ? (
        <Button
          variant="destructiveOutline"
          size="sm"
          aria-label={
            device.isThisDevice
              ? t(locale, "e2ee.devices.revokeThisConfirm")
              : t(locale, "e2ee.devices.revokeAria", { label: device.label })
          }
          onClick={() => onRevoke(device)}
        >
          {t(locale, "e2ee.devices.revoke")}
        </Button>
      ) : null}
    </SecurityActions>
  );
}
