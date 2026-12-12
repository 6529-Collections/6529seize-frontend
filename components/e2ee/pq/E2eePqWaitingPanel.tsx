"use client";

import { ShieldCheckIcon } from "@heroicons/react/24/outline";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/e2ee-pq";
import { E2eeCenteredMessage } from "../ui/E2eePageShell";
import { E2eePqKeyConflictWarning } from "./E2eePqKeyConflictWarning";
import { E2eePqOwnKeyChange } from "./E2eePqOwnKeyChange";
import { E2eePqThisDeviceApproval } from "./E2eePqThisDeviceApproval";
import type { E2eePqView } from "./useE2eePq";

/**
 * In place of the encrypted inbox while this device waits for approval: its
 * code to type on a device the person already has, or their recovery code.
 * When the profile's own key changed on another device, the accept for it
 * comes first (`ownKeyChange`).
 */
export function E2eePqWaitingPanel({ view }: { readonly view: E2eePqView }) {
  const locale = useBrowserLocale();
  const change = view.pq.ownKeyChange;
  const { keyConflict } = view.pq.thisDevice;
  const warning = keyConflict ? <E2eePqKeyConflictWarning /> : null;
  if (change) {
    return (
      <E2eeCenteredMessage
        icon={<ShieldCheckIcon className="tw-size-6" />}
        title={t(locale, "e2ee.pq.ownKey.title")}
      >
        {warning}
        <E2eePqOwnKeyChange engine={view.engine} change={change} />
      </E2eeCenteredMessage>
    );
  }
  return (
    <E2eeCenteredMessage
      icon={<ShieldCheckIcon className="tw-size-6" />}
      title={t(locale, "e2ee.pq.waiting.title")}
      body={keyConflict ? undefined : t(locale, "e2ee.pq.waiting.body")}
    >
      {warning}
      <E2eePqThisDeviceApproval
        keyConflict={keyConflict}
        engine={view.engine}
        approvalCode={view.pq.thisDevice.approvalCode}
        codeWaits={view.pq.signingWaits}
      />
    </E2eeCenteredMessage>
  );
}
