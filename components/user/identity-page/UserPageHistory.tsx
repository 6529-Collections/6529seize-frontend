"use client";

import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import UserPageCombinedActivityLog from "@/components/user/rep/UserPageCombinedActivityLog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { ComingRow, IDENTITY_CARD_CLASS } from "./identityPageUi";

/**
 * The History tab: 6529.io's Activity Log, and the identity's transactions
 * on the 6529 chain once the gateway can list them.
 */
export default function UserPageHistory({
  initialActivityLogParams,
}: {
  readonly initialActivityLogParams: ActivityLogParams;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-space-y-6" data-identity-tab="history">
      <div className="tw-hidden lg:tw-block">
        <UserPageCombinedActivityLog
          initialActivityLogParams={initialActivityLogParams}
        />
      </div>
      <div className="lg:tw-hidden">
        <UserPageCombinedActivityLog
          initialActivityLogParams={initialActivityLogParams}
          layout="mobile"
        />
      </div>
      <div className={IDENTITY_CARD_CLASS}>
        <ComingRow
          label={t(locale, "identityPage.history.chainTransactions")}
        />
      </div>
    </div>
  );
}
