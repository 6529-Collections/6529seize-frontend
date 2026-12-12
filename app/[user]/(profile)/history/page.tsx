import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import UserPageHistory from "@/components/user/identity-page/UserPageHistory";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";
import { getProfileLogTypes } from "@/helpers/profile-logs.helpers";
import { ProfileActivityFilterTargetType } from "@/types/enums";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.HISTORY];

const { Page, generateMetadata } = createUserTabPage<{
  readonly initialActivityLogParams: ActivityLogParams;
}>({
  subroute: TAB_CONFIG.route,
  Tab: ({ initialActivityLogParams }) => (
    <div className="tailwind-scope">
      <UserPageHistory initialActivityLogParams={initialActivityLogParams} />
    </div>
  ),
  // The Activity Log the Identity tab showed, from its first page.
  getTabProps: ({ profile }) =>
    Promise.resolve({
      initialActivityLogParams: {
        page: 1,
        pageSize: 10,
        logTypes: getProfileLogTypes({ logTypes: [] }),
        matter: null,
        targetType: ProfileActivityFilterTargetType.ALL,
        handleOrWallet: (
          profile.handle ??
          profile.wallets?.[0]?.wallet ??
          ""
        ).toLowerCase(),
        groupId: null,
      },
    }),
});

export default Page;
export { generateMetadata };
