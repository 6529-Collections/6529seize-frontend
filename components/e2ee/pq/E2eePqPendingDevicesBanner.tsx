"use client";

import { useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import { E2eeBanner } from "../ui/E2eeBanner";
import { useE2eeNow } from "../useE2eeNow";
import { formatPqPendingTitle } from "./e2eePqFormat";
import { E2eePqApproveForm } from "./E2eePqApproveForm";
import { useE2eePq } from "./useE2eePq";

/**
 * In the encrypted inbox, one banner per new device of this profile that
 * waits for approval (D258(b)): its name, kind and age, with the code
 * field when this device can approve, else where to approve it instead.
 */
export function E2eePqPendingDevicesBanner({
  className = "",
}: {
  readonly className?: string | undefined;
}) {
  const locale = useBrowserLocale();
  const now = useE2eeNow();
  const view = useE2eePq();
  const [approved, setApproved] = useState<string | null>(null);
  const pending = view?.pq.pendingOwnDevices ?? [];
  if (!view || (pending.length === 0 && approved === null)) {
    return null;
  }
  const { engine, pq } = view;
  return (
    <div className={`tw-flex tw-flex-col tw-gap-2 ${className}`}>
      {pending.map((device) => (
        <E2eeBanner key={device.deviceKey} tone="warning" live={false}>
          <p className="tw-m-0 tw-font-semibold">
            {formatPqPendingTitle(locale, device, now)}
          </p>
          <div className="tw-mt-2">
            {pq.thisDevice.canApprove ? (
              <E2eePqApproveForm
                engine={engine}
                pending={[...pending, ...pq.unboundOwnDevices]}
                label={t(locale, "e2ee.pq.approve.labelFor", {
                  label: device.label,
                })}
                onApproved={setApproved}
              />
            ) : (
              <p className="tw-m-0 tw-text-xs tw-opacity-90">
                {t(locale, "e2ee.pq.approve.elsewhere")}
              </p>
            )}
          </div>
        </E2eeBanner>
      ))}
      <output
        aria-live="polite"
        className="tw-block tw-text-sm tw-text-iron-300"
      >
        {approved === null
          ? null
          : t(locale, "e2ee.pq.approve.done", { label: approved })}
      </output>
    </div>
  );
}
