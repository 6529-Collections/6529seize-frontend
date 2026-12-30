"use client";

import { useState } from "react";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import type { E2eeDeviceInfo, E2eeEngine } from "@/lib/e2ee/types";
import { formatE2eeWallet } from "../e2eeFormat";
import { E2eePqApproveForm } from "../pq/E2eePqApproveForm";
import { type E2eePqView, useE2eePq } from "../pq/useE2eePq";

interface E2eeDeviceApprovalProps {
  readonly device: E2eeDeviceInfo;
  readonly engine: E2eeEngine | null;
}

const BOX_CLASS =
  "tw-mt-2 tw-rounded-md tw-border tw-border-solid tw-border-amber-500/30 tw-bg-amber-500/10 tw-p-2 tw-text-xs tw-text-amber-100";

/**
 * A device of a profile with post-quantum protection (D258(b)) that waits
 * for approval: the code it shows approves it here, or, when this device
 * can't approve, where to approve it instead.
 */
function PqDeviceApproval({
  device,
  view,
}: {
  readonly device: E2eeDeviceInfo;
  readonly view: E2eePqView;
}) {
  const locale = useBrowserLocale();
  return (
    <div className={BOX_CLASS}>
      <p className="tw-m-0 tw-font-semibold">
        {t(locale, "e2ee.pq.pending.row")}
      </p>
      <div className="tw-mt-2">
        {view.pq.thisDevice.canApprove ? (
          <E2eePqApproveForm
            engine={view.engine}
            pending={[
              ...view.pq.pendingOwnDevices,
              ...view.pq.unboundOwnDevices,
            ]}
            label={t(locale, "e2ee.pq.approve.labelFor", {
              label: device.label,
            })}
          />
        ) : (
          <p className="tw-m-0">{t(locale, "e2ee.pq.approve.elsewhere")}</p>
        )}
      </div>
    </div>
  );
}

/**
 * Another device of this profile that this device does not add to chats
 * yet (`needsApproval`): says so, with "Add device" when the engine can
 * approve it here, or its approval code once the profile has turned on
 * post-quantum protection. Renders nothing for any other device.
 */
export function E2eeDeviceApproval({
  device,
  engine,
}: E2eeDeviceApprovalProps) {
  const locale = useBrowserLocale();
  const pq = useE2eePq();
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  if (device.needsApproval !== true || device.revokedAt !== null) {
    return null;
  }
  if (pq?.pq.enrolled) {
    return <PqDeviceApproval device={device} view={pq} />;
  }
  const wallet = formatE2eeWallet(device.wallet);
  const add = async () => {
    if (!engine || adding) {
      return;
    }
    setAdding(true);
    setFailed(false);
    try {
      await engine.trustDevice(device.deviceKey);
    } catch {
      setFailed(true);
    } finally {
      setAdding(false);
    }
  };
  return (
    <div className={BOX_CLASS}>
      <p className="tw-m-0 tw-font-semibold">
        {t(locale, "e2ee.devices.needsApproval")}
      </p>
      <p className="tw-m-0 tw-mt-1" title={device.wallet}>
        {wallet
          ? t(locale, "e2ee.devices.needsApprovalHint", { wallet })
          : t(locale, "e2ee.devices.needsApprovalHintNoWallet")}
      </p>
      {engine ? (
        <Button
          variant="secondary"
          size="xs"
          className="tw-mt-2"
          loading={adding}
          disabled={adding}
          onClick={() => void add()}
          aria-label={t(locale, "e2ee.banner.addDeviceAria", { wallet })}
        >
          {t(locale, "e2ee.banner.addDevice")}
        </Button>
      ) : null}
      {failed ? (
        <p role="alert" className="tw-m-0 tw-mt-1 tw-text-rose-200">
          {t(locale, "e2ee.banner.deviceActionFailed")}
        </p>
      ) : null}
    </div>
  );
}
