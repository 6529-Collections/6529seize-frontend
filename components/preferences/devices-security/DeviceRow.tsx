"use client";

import { formatE2eeDate } from "@/components/e2ee/e2eeFormat";
import { E2eeDeviceApproval } from "@/components/e2ee/devices/E2eeDeviceApproval";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { E2eeDeviceInfo, E2eeEngine } from "@/lib/e2ee/types";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/devices-security";
import type { SecurityDevice } from "./classifyDevices";
import { DeviceActions, type DeviceActionProps } from "./DeviceActions";
import { RevokeBlockerNote } from "./RevokeBlockerNote";
import type { RevokeBlocker } from "./useSecurityDevices";
import {
  DeviceMeta,
  formatDeviceWithPermissions,
  PermissionChips,
  PlatformIcon,
} from "./DeviceParts";

export function DeviceRow({
  device,
  isNew = false,
  approval = null,
  engine = null,
  revokeBlocker,
  ...actions
}: DeviceActionProps & {
  readonly device: SecurityDevice;
  /** Announced by the new-device alert: marked to match it. */
  readonly isNew?: boolean;
  /** This profile's device not added here yet: "Add device". */
  readonly approval?: E2eeDeviceInfo | null;
  readonly engine?: E2eeEngine | null;
  readonly revokeBlocker: RevokeBlocker | null;
}) {
  const locale = useBrowserLocale();
  return (
    <li className="tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-3">
      <div className="tw-flex tw-min-w-0 tw-flex-1 tw-basis-56 tw-items-start tw-gap-3">
        <PlatformIcon platform={device.platform} />
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-2">
          <div className="tw-flex tw-items-start tw-justify-between tw-gap-2">
            <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2">
              <span className="tw-min-w-0 tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50">
                {device.label}
              </span>
              {isNew ? (
                <span className="tw-rounded-full tw-bg-amber-500/15 tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-amber-200">
                  {t(locale, "devicesSecurity.row.new")}
                </span>
              ) : null}
            </div>
            <DeviceActions device={device} {...actions} />
          </div>
          <PermissionChips locale={locale} device={device} />
          <DeviceMeta locale={locale} device={device} />
          {approval ? (
            <E2eeDeviceApproval device={approval} engine={engine} />
          ) : null}
          {device.unverified ? (
            <p className="tw-m-0 tw-text-xs tw-text-amber-200">
              {t(locale, "devicesSecurity.unverified")}
            </p>
          ) : null}
        </div>
      </div>
      {!actions.canRevoke && revokeBlocker ? (
        <RevokeBlockerNote blocker={revokeBlocker} />
      ) : null}
    </li>
  );
}

/** One line per ended device: what it held, when it was set up and ended. */
export function HistoryRow({ device }: { readonly device: SecurityDevice }) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const revokedAt =
    device.signedPosts?.status === "revoked" ||
    device.encryptedDms?.status === "revoked";
  return (
    <li className="tw-flex tw-items-start tw-gap-3 tw-py-2">
      <PlatformIcon platform={device.platform} />
      <div className="tw-min-w-0 tw-flex-1">
        <p className="tw-m-0 tw-break-words tw-text-sm tw-text-iron-200">
          {formatDeviceWithPermissions(locale, device)}
        </p>
        <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-text-iron-400">
          {t(
            locale,
            revokedAt
              ? "devicesSecurity.history.revoked"
              : "devicesSecurity.history.expired",
            {
              setUp: formatE2eeDate(locale, device.createdAt, zone),
              ended: formatE2eeDate(
                locale,
                device.endedAt ?? device.createdAt,
                zone
              ),
            }
          )}
        </p>
      </div>
    </li>
  );
}
