"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee";
import type { E2eeDeviceInfo } from "@/lib/e2ee/types";
import { formatE2eeDate } from "../e2eeFormat";
import { formatPqPlatform } from "./e2eePqFormat";

export function E2eePqDeviceChoices({
  devices,
  kept,
  onToggle,
}: {
  readonly devices: readonly E2eeDeviceInfo[];
  readonly kept: ReadonlySet<string>;
  readonly onToggle: (deviceKey: string, keep: boolean) => void;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  return (
    <ul className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0">
      {devices.map((device) => (
        <li key={device.deviceKey}>
          <label className="tw-flex tw-cursor-pointer tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900 tw-p-3 has-[:disabled]:tw-cursor-default">
            <input
              type="checkbox"
              checked={kept.has(device.deviceKey)}
              disabled={device.isThisDevice}
              onChange={(event) =>
                onToggle(device.deviceKey, event.target.checked)
              }
              className="tw-mt-1 tw-size-4 tw-shrink-0 tw-accent-primary-500"
            />
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
              <span className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
                <span className="tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50">
                  {device.label}
                </span>
                {device.isThisDevice ? (
                  <span className="tw-rounded-full tw-bg-primary-500/15 tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-primary-300">
                    {t(locale, "e2ee.devices.thisDevice")}
                  </span>
                ) : null}
              </span>
              <span className="tw-text-xs tw-text-iron-400">
                {formatPqPlatform(locale, device.platform)}
                <span aria-hidden="true"> · </span>
                {t(locale, "e2ee.devices.created", {
                  date: formatE2eeDate(locale, device.createdAt, zone),
                })}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
