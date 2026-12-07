"use client";

import { ShieldCheckIcon } from "@heroicons/react/24/outline";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { E2eeCenteredMessage } from "../ui/E2eePageShell";
import { E2eePqThisDeviceApproval } from "./E2eePqThisDeviceApproval";
import type { E2eePqView } from "./useE2eePq";

/**
 * In place of the encrypted inbox while this device waits for approval: its
 * code to type on a device the person already has, or their recovery code.
 */
export function E2eePqWaitingPanel({ view }: { readonly view: E2eePqView }) {
  const locale = useBrowserLocale();
  return (
    <E2eeCenteredMessage
      icon={<ShieldCheckIcon className="tw-size-6" />}
      title={t(locale, "e2ee.pq.waiting.title")}
      body={t(locale, "e2ee.pq.waiting.body")}
    >
      <E2eePqThisDeviceApproval
        engine={view.engine}
        approvalCode={view.pq.thisDevice.approvalCode}
      />
    </E2eeCenteredMessage>
  );
}
