"use client";

import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import UserPageCombinedActivityLog from "@/components/user/rep/UserPageCombinedActivityLog";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import IdentityHistory from "./IdentityHistory";

export default function UserPageHistory({
  profile,
  initialActivityLogParams,
}: {
  readonly profile: ApiIdentity;
  readonly initialActivityLogParams: ActivityLogParams;
}) {
  return (
    <div className="tw-space-y-6" data-identity-tab="history">
      <IdentityHistory profile={profile} />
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
    </div>
  );
}
