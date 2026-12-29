import {
  EllipsisHorizontalIcon,
  NoSymbolIcon,
  PencilIcon,
} from "@heroicons/react/24/outline";
import { CompactMenu, type CompactMenuItem } from "@/components/compact-menu";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/devices-security";
import type { SecurityDevice } from "./classifyDevices";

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
}: DeviceActionProps & { readonly device: SecurityDevice }) {
  const locale = useBrowserLocale();
  const items: CompactMenuItem[] = [];
  if (canRename) {
    items.push({
      id: "rename",
      label: t(locale, "devicesSecurity.device.rename"),
      ariaLabel: device.isThisDevice
        ? t(locale, "devicesSecurity.device.renameThisAria")
        : t(locale, "devicesSecurity.device.renameAria", {
            label: device.label,
          }),
      icon: <PencilIcon aria-hidden="true" className="tw-size-4" />,
      onSelect: () => onRename(device),
    });
  }
  if (canRevoke) {
    items.push({
      id: "revoke",
      label: t(locale, "e2ee.devices.revoke"),
      ariaLabel: device.isThisDevice
        ? t(locale, "devicesSecurity.device.revokeThisAria")
        : t(locale, "e2ee.devices.revokeAria", { label: device.label }),
      icon: <NoSymbolIcon aria-hidden="true" className="tw-size-4" />,
      className: "!tw-text-red",
      onSelect: () => onRevoke(device),
    });
  }
  if (items.length === 0) return null;

  return (
    <CompactMenu
      aria-label={
        device.isThisDevice
          ? t(locale, "devicesSecurity.thisDevice.more")
          : t(locale, "devicesSecurity.row.more", { label: device.label })
      }
      trigger={
        <EllipsisHorizontalIcon aria-hidden="true" className="tw-size-5" />
      }
      className="-tw-my-2 -tw-mr-1.5 tw-flex tw-shrink-0"
      triggerClassName="tw-size-9 tw-p-0 aria-expanded:tw-bg-iron-800 desktop-hover:hover:tw-bg-iron-800"
      menuClassName="tailwind-scope"
      itemClassName="tw-min-h-11"
      autoFocusItem={false}
      items={items}
    />
  );
}
