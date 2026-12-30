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
    <div className="tw-space-y-8 md:tw-space-y-10" data-identity-tab="history">
      <IdentityHistory profile={profile} />
      <div className="tw-hidden lg:tw-block">
        <UserPageCombinedActivityLog
          headingClassName="tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
          initialActivityLogParams={initialActivityLogParams}
        />
      </div>
      <div className="lg:tw-hidden">
        <UserPageCombinedActivityLog
          headingClassName="tw-m-0 tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
          initialActivityLogParams={initialActivityLogParams}
          layout="mobile"
        />
      </div>
    </div>
  );
}
