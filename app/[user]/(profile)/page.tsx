import type { ActivityLogParams } from "@/components/profile-activity/ProfileActivityLogs";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
} from "@/components/user/layout/userTabs.config";
import UserPageRepWrapper from "@/components/user/rep/UserPageRepWrapper";
import type { ApiProfileRepRatesState } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { convertActivityLogParams } from "@/helpers/profile-logs.helpers";
import { RateMatter } from "@/types/enums";

import {
  dehydrateTabReads,
  firstActivityLogParams,
  tabFirstReadContext,
} from "@/app/[user]/_lib/tabFirstReads";
import { createUserTabPage } from "@/app/[user]/_lib/userTabPageFactory";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { loadProfileStatements } from "@/helpers/user-page.server";
import {
  nicOverviewQueryOptions,
  profileActivityLogsQueryOptions,
  repCategoriesQueryOptions,
  repOverviewQueryOptions,
} from "@/services/api/profile-page-queries";
import {
  HydrationBoundary,
  QueryClient,
  type DehydratedState,
} from "@tanstack/react-query";
import { userAgent } from "next/server";
export interface UserPageRepPropsRepRates {
  readonly ratings: ApiProfileRepRatesState;
  readonly rater: string | null;
}

function RepTab({
  profile,
  initialActivityLogParams,
  initialQueries,
}: {
  readonly profile: ApiIdentity;
  readonly initialActivityLogParams: ActivityLogParams;
  readonly initialQueries: DehydratedState | undefined;
}) {
  return (
    <HydrationBoundary state={initialQueries}>
      <div className="tailwind-scope">
        <UserPageRepWrapper
          profile={profile}
          initialActivityLogParams={initialActivityLogParams}
        />
      </div>
    </HydrationBoundary>
  );
}

async function prepareRepTab({
  profile,
  user,
}: {
  readonly profile: ApiIdentity;
  readonly user: string;
}) {
  const initialActivityLogParams = firstActivityLogParams(profile);
  const context = await tabFirstReadContext();
  if (!context) {
    return { initialActivityLogParams, initialQueries: undefined };
  }
  const { apiHeaders, requestHeaders, viewer } = context;
  const queryClient = new QueryClient();

  if (profile.id) {
    void queryClient.prefetchQuery(
      repOverviewQueryOptions(user, "incoming", viewer, apiHeaders)
    );
    void queryClient.prefetchInfiniteQuery(
      repCategoriesQueryOptions(user, "incoming", viewer, apiHeaders)
    );
    void queryClient.prefetchQuery(
      nicOverviewQueryOptions(user, "incoming", viewer, apiHeaders)
    );
  }
  // The statements endpoint returns the same moderated list to every viewer.
  // Reuse the public key and the request already shared by metadata and header.
  void queryClient.prefetchQuery({
    queryKey: [QueryKey.PROFILE_CIC_STATEMENTS, user],
    queryFn: () => loadProfileStatements(user),
  });

  // The browser's breakpoint remains authoritative. On a phone the REP card
  // shows its activity here; the whole Activity Log is in the History tab.
  const { device } = userAgent({ headers: requestHeaders });
  const mobile =
    requestHeaders.get("sec-ch-ua-mobile") === "?1" ||
    device.type === "mobile" ||
    device.type === "tablet";
  if (initialActivityLogParams.handleOrWallet && mobile) {
    const params = convertActivityLogParams({
      params: {
        ...initialActivityLogParams,
        matter: RateMatter.REP,
      },
      disableActiveGroup: false,
    });
    void queryClient.prefetchQuery(
      profileActivityLogsQueryOptions(params, viewer, apiHeaders)
    );
  }

  return {
    initialActivityLogParams,
    initialQueries: dehydrateTabReads(queryClient),
  };
}

const TAB_CONFIG = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.REP];

const { Page, generateMetadata } = createUserTabPage({
  subroute: TAB_CONFIG.route,
  Tab: RepTab,
  getTabProps: prepareRepTab,
});

export default Page;
export { generateMetadata };
