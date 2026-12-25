import {
  dehydrateTabReads,
  firstActivityLogParams,
  tabFirstReadContext,
} from "@/app/[user]/_lib/tabFirstReads";
import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import UserPageHistory from "@/components/user/identity-page/UserPageHistory";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { convertActivityLogParams } from "@/helpers/profile-logs.helpers";
import { profileActivityLogsQueryOptions } from "@/services/api/profile-page-queries";
import {
  HydrationBoundary,
  QueryClient,
  type DehydratedState,
} from "@tanstack/react-query";

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.HISTORY];

/**
 * The Activity Log the Identity tab showed, from its first page. A document
 * load starts that page's read on the server, so the log can fill in as soon
 * as the page hydrates, at every width.
 */
async function prepareHistoryTab({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const initialActivityLogParams = firstActivityLogParams(profile);
  const context = await tabFirstReadContext();
  if (!context || !initialActivityLogParams.handleOrWallet) {
    return { initialActivityLogParams, initialQueries: undefined };
  }
  const queryClient = new QueryClient();
  void queryClient.prefetchQuery(
    profileActivityLogsQueryOptions(
      convertActivityLogParams({
        params: initialActivityLogParams,
        disableActiveGroup: false,
      }),
      context.viewer,
      context.apiHeaders
    )
  );
  return {
    initialActivityLogParams,
    initialQueries: dehydrateTabReads(queryClient),
  };
}

const { Page, generateMetadata } = createUserTabPage<{
  readonly initialActivityLogParams: ActivityLogParams;
  readonly initialQueries: DehydratedState | undefined;
}>({
  subroute: TAB_CONFIG.route,
  Tab: ({ profile, initialActivityLogParams, initialQueries }) => (
    <HydrationBoundary state={initialQueries}>
      <div className="tailwind-scope">
        <UserPageHistory
          profile={profile}
          initialActivityLogParams={initialActivityLogParams}
        />
      </div>
    </HydrationBoundary>
  ),
  getTabProps: prepareHistoryTab,
});

export default Page;
export { generateMetadata };
